import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { apiRoot, identifier as q, IsolatedCluster, literal } from './isolated-cluster.js';
import { fixtureGraph, fixtureId, fixtures, type FixtureRow } from './isolated-fixtures.js';

// This file is deliberately excluded from the offline runner's explicit file list.
assert.ok(process.argv.includes('--run-isolated-security'), 'Explicit --run-isolated-security opt-in is required.');
const binaryDirectory = process.argv.find(v => v.startsWith('--postgres-bin='))?.slice('--postgres-bin='.length);
assert.ok(binaryDirectory, 'Supply --postgres-bin=<installed PostgreSQL 17 bin directory>.');
type Client = Awaited<ReturnType<IsolatedCluster['connection']>>;
interface TableAccess { name: string; update: string[]; delete: boolean }
const read = (p: string) => readFileSync(join(apiRoot, p), 'utf8');
const manifest = JSON.parse(read('prisma/security/access-manifest.json')) as { tables: TableAccess[]; apiRoles: string[]; initialMigrationSha256: string };
assert.equal(createHash('sha256').update(readFileSync(join(apiRoot, 'prisma/migrations/20261120000000_initial/migration.sql'))).digest('hex'), manifest.initialMigrationSha256);
const cluster = new IsolatedCluster(binaryDirectory);
const results: Record<string, unknown> = { target: 'disposable loopback cluster only', liveConnections: 0 };
let phase = 'cluster setup';
let checks = 0;
let owner: Client | undefined;
let runtime: Client | undefined;
let prisma: PrismaClient | undefined;
const pgCode = (error: unknown) => (error as { code?: string }).code ?? 'unknown';
async function denied(client: Client, sql: string, values: unknown[] = [], expected = '42501') {
  await assert.rejects(() => client.query(sql, values), error => {
    assert.equal(pgCode(error), expected, `Expected PostgreSQL ${expected}, got ${pgCode(error)} during ${phase}`);
    return true;
  });
  checks++;
}
function insertion(table: string, row: FixtureRow) {
  const columns = Object.keys(row);
  return { text: `INSERT INTO public.${q(table)} (${columns.map(q).join(',')}) VALUES (${columns.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING *`, values: Object.values(row) };
}
async function insert(client: Client, table: string, row: FixtureRow) {
  const statement = insertion(table, row);
  const result = await client.query(statement.text, statement.values);
  assert.equal(result.rowCount, 1); checks++;
}
async function script(name: string) {
  assert.ok(owner);
  return owner.query(read('prisma/security/' + name));
}
async function rollbackScriptFailure(sql: string, expected: string) {
  assert.ok(owner);
  try { await denied(owner, sql, [], expected); } finally { await owner.query('ROLLBACK'); }
}
async function snapshot(name: string) {
  const data = await script('00-capture-state.sql');
  writeFileSync(join(cluster.directory, name + '.json'), JSON.stringify(data, null, 2));
}

try {
  await cluster.start();
  owner = await cluster.connection();
  results.version = (await owner.query('SHOW server_version')).rows[0].server_version;
  results.encoding = (await owner.query('SHOW server_encoding')).rows[0].server_encoding;
  results.host = '127.0.0.1'; results.port = cluster.port;
  console.log('Disposable PostgreSQL identity verified; applying unchanged initial migration locally.');
  phase = 'initial migration';
  await cluster.migrate();
  const inventory = (await owner.query(`SELECT
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname<>'_prisma_migrations') AS tables,
    (SELECT count(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typtype='e') AS enums,
    (SELECT count(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND r.relname<>'_prisma_migrations' AND c.contype='p') AS primary_keys,
    (SELECT count(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND r.relname<>'_prisma_migrations' AND c.contype='f') AS foreign_keys,
    (SELECT count(*)::int FROM pg_index i JOIN pg_class r ON r.oid=i.indrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND r.relname<>'_prisma_migrations' AND NOT i.indisprimary) AS explicit_indexes,
    (SELECT count(*)::int FROM pg_index i JOIN pg_class r ON r.oid=i.indrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND r.relname<>'_prisma_migrations' AND i.indpred IS NOT NULL AND i.indisunique) AS partial_unique,
    (SELECT count(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND r.relname<>'_prisma_migrations' AND c.contype='c') AS checks`)).rows[0];
  assert.deepEqual(inventory, { tables: 22, enums: 13, primary_keys: 22, foreign_keys: 35, explicit_indexes: 59, partial_unique: 7, checks: 14 });
  const history = (await owner.query('SELECT migration_name, checksum, finished_at IS NOT NULL AS finished, rolled_back_at IS NULL AS active FROM public._prisma_migrations')).rows;
  assert.deepEqual(history, [{ migration_name: '20261120000000_initial', checksum: manifest.initialMigrationSha256, finished: true, active: true }]);
  results.inventory = inventory;

  phase = 'simulated Supabase baseline';
  for (const role of manifest.apiRoles) {
    await owner.query(`CREATE ROLE ${q(role)} LOGIN NOINHERIT ${role === 'service_role' ? 'BYPASSRLS' : 'NOBYPASSRLS'} PASSWORD ${literal(cluster.runtimePassword)}`);
  }
  const targets = [...manifest.tables.map(t => t.name), '_prisma_migrations'].map(t => 'public.' + q(t)).join(',');
  await owner.query(`GRANT USAGE ON SCHEMA public TO ${manifest.apiRoles.map(q).join(',')}; GRANT ALL PRIVILEGES ON TABLE ${targets} TO PUBLIC, ${manifest.apiRoles.map(q).join(',')}; GRANT UPDATE (role) ON public."user" TO authenticated; ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role, authenticator; ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role, authenticator; CREATE TABLE public.unrelated_test (id integer); GRANT SELECT ON public.unrelated_test TO anon;`);
  const unrelated = (await owner.query("SELECT relacl::text, relowner::int FROM pg_class WHERE oid='public.unrelated_test'::regclass")).rows;
  await snapshot('baseline');
  phase = 'prepared role and security SQL';
  await script('01-create-runtime-role.sql');
  assert.equal((await owner.query("SELECT rolcanlogin FROM pg_roles WHERE rolname='sellio_runtime'")).rows[0].rolcanlogin, false);
  await rollbackScriptFailure(read('prisma/security/01-create-runtime-role.sql'), 'P0001');
  // Recovery regression: a mid-transaction failure must leave baseline grants and RLS intact.
  const accessSql = read('prisma/security/02-apply-runtime-access.sql');
  const failureSql = accessSql.replace(/(REVOKE ALL PRIVILEGES ON TABLE[^;]+;)/, '$1\nSELECT 1/0;');
  await rollbackScriptFailure(failureSql, '22012');
  assert.equal((await owner.query("SELECT relrowsecurity FROM pg_class WHERE oid='public.\"user\"'::regclass")).rows[0].relrowsecurity, false);
  assert.equal((await owner.query("SELECT has_table_privilege('anon','public.\"user\"','SELECT') AS allowed")).rows[0].allowed, true);
  await script('02-apply-runtime-access.sql');
  await script('03-verify-runtime-access.sql');
  await snapshot('secured');
  assert.deepEqual((await owner.query("SELECT relacl::text, relowner::int FROM pg_class WHERE oid='public.unrelated_test'::regclass")).rows, unrelated);
  const policies = (await owner.query('SELECT polcmd::text AS command, count(*)::int AS count FROM pg_policy GROUP BY polcmd ORDER BY polcmd')).rows;
  assert.deepEqual(policies, [{ command: 'a', count: 22 }, { command: 'd', count: 5 }, { command: 'r', count: 22 }, { command: 'w', count: 17 }]);
  results.policies = policies;
  // Activation is confined to this freshly owned cluster; no persistent secret file is used.
  await owner.query(`ALTER ROLE sellio_runtime LOGIN PASSWORD ${literal(cluster.runtimePassword)}`);
  runtime = await cluster.connection('sellio_runtime');
  assert.deepEqual((await runtime.query("SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls,rolinherit FROM pg_roles WHERE rolname=current_user")).rows[0], { rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolreplication: false, rolbypassrls: false, rolinherit: false });
  phase = 'valid synthetic runtime inserts';
  for (const [table, row] of fixtures) await insert(runtime, table, row);
  for (const role of ['MANAGER', 'ADMIN']) {
    const statement = insertion('user', { ...fixtures[0][1], id: fixtureId(role === 'ADMIN' ? 201 : 202), auth_id: fixtureId(role === 'ADMIN' ? 203 : 204), role });
    await denied(runtime, statement.text, statement.values);
  }

  phase = 'complete table and column permission matrix';
  const tableResults: Record<string, unknown>[] = [];
  for (const table of manifest.tables) {
    assert.equal((await runtime.query(`SELECT * FROM public.${q(table.name)}`)).rowCount, 1);
    const columns: string[] = (await owner.query('SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum', ['public.' + q(table.name)])).rows.map(r => r.attname as string);
    let allowed = 0; let blocked = 0;
    for (const column of columns) {
      const sql: string = `UPDATE public.${q(table.name)} SET ${q(column)}=${q(column)} RETURNING *`;
      if (table.update.includes(column)) { assert.equal((await runtime.query(sql)).rowCount, 1); allowed++; checks++; }
      else { await denied(runtime, sql); blocked++; }
    }
    if (table.delete) {
      await runtime.query('BEGIN');
      try { assert.equal((await runtime.query(`DELETE FROM public.${q(table.name)} RETURNING *`)).rowCount, 1); checks++; }
      finally { await runtime.query('ROLLBACK'); }
    } else await denied(runtime, `DELETE FROM public.${q(table.name)} RETURNING *`);
    await denied(runtime, `TRUNCATE public.${q(table.name)}`);
    tableResults.push({ table: table.name, select: 'PASS', insert: 'PASS', allowedColumnUpdates: allowed, deniedColumnUpdates: blocked, delete: table.delete ? 'allowed' : 'denied' });
  }
  results.matrix = tableResults;
  for (const sql of ['SELECT * FROM public._prisma_migrations', 'INSERT INTO public._prisma_migrations DEFAULT VALUES', 'UPDATE public._prisma_migrations SET checksum=checksum', 'DELETE FROM public._prisma_migrations', 'TRUNCATE public._prisma_migrations',
    'CREATE TABLE public.runtime_forbidden(id integer)', 'CREATE SCHEMA runtime_forbidden', 'CREATE DATABASE runtime_forbidden', 'CREATE ROLE runtime_forbidden', 'SET ROLE postgres', 'SET ROLE service_role',
    'ALTER TABLE public."user" DISABLE ROW LEVEL SECURITY', 'ALTER TABLE public."user" ADD COLUMN forbidden integer', 'ALTER TABLE public."user" OWNER TO sellio_runtime', 'DROP TABLE public.payment_event']) await denied(runtime, sql);
  // PostgreSQL may warn rather than throw on an unauthorized GRANT: verify no escalation.
  await runtime.query('GRANT UPDATE (role) ON public."user" TO sellio_runtime');
  assert.equal((await owner.query("SELECT has_column_privilege('sellio_runtime','public.\"user\"','role','UPDATE') AS allowed")).rows[0].allowed, false);
  await runtime.query('CREATE TEMP TABLE deferred_temporary(id integer); DROP TABLE deferred_temporary');
  results.deferredTemporary = 'Inherited PUBLIC TEMPORARY remains usable as approved';

  phase = 'API identities and history';
  for (const [roleIndex, role] of manifest.apiRoles.entries()) {
    const api = await cluster.connection(role);
    try {
      for (const [tableIndex, table] of manifest.tables.entries()) {
        await denied(api, `SELECT * FROM public.${q(table.name)}`);
        const graph = fixtureGraph(1000 + roleIndex * 30000 + tableIndex * 1000);
        const index = graph.findIndex(([name]) => name === table.name);
        assert.ok(index >= 0);
        for (const [parent, row] of graph.slice(0, index)) await insert(owner, parent, row);
        const row = graph[index][1];
        // Prove the exact candidate passes integrity checks before testing its ACL denial.
        await owner.query('BEGIN');
        try { await insert(owner, table.name, row); } finally { await owner.query('ROLLBACK'); }
        const statement = insertion(table.name, row);
        await denied(api, statement.text, statement.values);
        const column = Object.keys(row)[0];
        await denied(api, `UPDATE public.${q(table.name)} SET ${q(column)}=${q(column)}`);
        await denied(api, `DELETE FROM public.${q(table.name)}`);
        await denied(api, `TRUNCATE public.${q(table.name)}`);
      }
      for (const sql of ['SELECT * FROM public._prisma_migrations', 'INSERT INTO public._prisma_migrations DEFAULT VALUES', 'UPDATE public._prisma_migrations SET checksum=checksum', 'DELETE FROM public._prisma_migrations']) await denied(api, sql);
    } finally { api.release(); }
  }
  phase = 'RLS independently of ACLs';
  const visibleUserCount = (await owner.query('SELECT count(*)::int AS count FROM public."user"')).rows[0].count as number;
  for (const role of manifest.apiRoles) {
    const api = await cluster.connection(role);
    try {
      // Owner and test client transactions have separate, explicitly restored ACL scopes.
      await owner.query('BEGIN');
      await owner.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON public."user" TO ${q(role)}`);
      await owner.query('COMMIT');
      try {
        assert.equal((await api.query('SELECT * FROM public."user"')).rowCount, role === 'service_role' ? visibleUserCount : 0);
        await api.query('BEGIN');
        try {
          const row = { ...fixtures[0][1], id: fixtureId(300), auth_id: fixtureId(301) };
          if (role === 'service_role') await insert(api, 'user', row);
          else { const statement = insertion('user', row); await denied(api, statement.text, statement.values); }
        } finally { await api.query('ROLLBACK'); }
        await api.query('BEGIN');
        try {
          assert.equal((await api.query('UPDATE public."user" SET email=email')).rowCount, role === 'service_role' ? visibleUserCount : 0);
          if (role === 'service_role') {
            await insert(api, 'user', { ...fixtures[0][1], id: fixtureId(302), auth_id: fixtureId(303) });
            assert.equal((await api.query('DELETE FROM public."user" WHERE id=$1', [fixtureId(302)])).rowCount, 1);
          } else assert.equal((await api.query('DELETE FROM public."user"')).rowCount, 0);
        } finally { await api.query('ROLLBACK'); }
      } finally { await owner.query(`REVOKE ALL PRIVILEGES ON public."user" FROM ${q(role)}`); }
    } finally { api.release(); }
  }
  await script('03-verify-runtime-access.sql');

  phase = 'future defaults and fail-closed recovery';
  await owner.query('BEGIN');
  try {
    await owner.query('CREATE TABLE public.future_test(id integer); CREATE SEQUENCE public.future_sequence; CREATE FUNCTION public.future_function() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$; REVOKE EXECUTE ON FUNCTION public.future_function() FROM PUBLIC,anon,authenticated,service_role,authenticator,sellio_runtime;');
    for (const role of [...manifest.apiRoles, 'sellio_runtime']) {
      assert.equal((await owner.query("SELECT has_table_privilege($1,'public.future_test','SELECT') AS allowed", [role])).rows[0].allowed, false);
      assert.equal((await owner.query("SELECT has_sequence_privilege($1,'public.future_sequence','USAGE') AS allowed", [role])).rows[0].allowed, false);
      assert.equal((await owner.query("SELECT has_function_privilege($1,'public.future_function()','EXECUTE') AS allowed", [role])).rows[0].allowed, false);
    }
  } finally { await owner.query('ROLLBACK'); }
  // Capture exact secure ACL, introduce a scoped regression, then restore that secure state.
  const secureAcl = (await owner.query("SELECT relacl::text FROM pg_class WHERE oid='public.\"user\"'::regclass")).rows;
  await owner.query('GRANT SELECT ON public."user" TO anon');
  await assert.rejects(() => script('03-verify-runtime-access.sql'), e => pgCode(e) === 'P0001');
  await owner.query('ROLLBACK; REVOKE SELECT ON public."user" FROM anon');
  assert.deepEqual((await owner.query("SELECT relacl::text FROM pg_class WHERE oid='public.\"user\"'::regclass")).rows, secureAcl);
  await script('03-verify-runtime-access.sql');

  phase = 'Prisma runtime compatibility';
  // The disposable loopback cluster tests SQL/Prisma behavior, not hosted startup/TLS policy.
  prisma = new PrismaClient({ adapter: new PrismaPg({
    connectionString: cluster.url('sellio_runtime'), connectionTimeoutMillis: 5000, statement_timeout: 5000,
  }) });
  const runtimePrisma = prisma;
  const identity = await prisma.$queryRawUnsafe<{ marker: string }[]>("SELECT current_setting('cluster_name')::text AS marker");
  assert.equal(identity[0].marker, cluster.marker);
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: fixtureId(1) } })).role, 'CUSTOMER');
  const created = await prisma.user.create({ data: { id: fixtureId(400), authId: fixtureId(401), email: 'prisma@isolated.invalid', addresses: { create: { recipientName: 'Prisma Fixture', line1: '2 Test Street', city: 'Test City', postalCode: '00000', countryCode: 'US' } } }, include: { addresses: true } });
  assert.equal(created.addresses.length, 1);
  await prisma.user.update({ where: { id: created.id }, data: { firstName: 'Updated' } });
  await prisma.brand.upsert({ where: { slug: 'prisma-brand' }, create: { name: 'Prisma Brand', slug: 'prisma-brand' }, update: { name: 'Updated Brand' } });
  await prisma.brand.upsert({ where: { slug: 'prisma-brand' }, create: { name: 'Prisma Brand', slug: 'prisma-brand' }, update: { name: 'Updated Brand' } });
  await prisma.address.delete({ where: { id: created.addresses[0].id } });
  for (const operation of [() => runtimePrisma.user.update({ where: { id: created.id }, data: { role: 'ADMIN' } }), () => runtimePrisma.user.delete({ where: { id: created.id } }), () => runtimePrisma.order.update({ where: { id: fixtureId(14) }, data: { grandTotal: '20.00' } })]) {
    await assert.rejects(operation, e => {
      assert.equal(pgCode(e), 'P2039', 'Pinned Prisma must return its observed unmapped-driver error.');
      const failure = e as { meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } };
      assert.equal(failure.meta?.driverAdapterError?.cause?.originalCode, '42501', 'Underlying error must be insufficient_privilege.');
      return true;
    });
  }
  await assert.rejects(() => runtimePrisma.$transaction(async tx => { await tx.user.update({ where: { id: created.id }, data: { firstName: 'Must Roll Back' } }); throw new Error('synthetic rollback'); }), /synthetic rollback/);
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: created.id } })).firstName, 'Updated');
  await prisma.$transaction(async tx => { await tx.payment.update({ where: { id: fixtureId(19) }, data: { status: 'SUCCEEDED' } }); await tx.order.update({ where: { id: fixtureId(14) }, data: { reconciliationStatus: 'REQUIRED' } }); }, { maxWait: 5000, timeout: 5000 });
  await prisma.inventoryMovement.create({ data: { inventoryItemId: fixtureId(10), quantityDelta: 1, reason: 'ADJUSTMENT' } });
  await prisma.inventoryItem.update({ where: { id: fixtureId(10) }, data: { quantityOnHand: 12, quantityReserved: 2 } });
  await prisma.category.update({ where: { id: fixtureId(4) }, data: { name: 'Updated category' } });
  await prisma.product.update({ where: { id: fixtureId(5) }, data: { description: 'Updated catalog fixture' } });
  await prisma.cart.update({ where: { id: fixtureId(11) }, data: { revision: 1 } });
  await prisma.checkoutAttempt.update({ where: { id: fixtureId(13) }, data: { status: 'PROCESSING', retryCount: 1 } });
  await prisma.inventoryReservation.update({ where: { id: fixtureId(15) }, data: { status: 'RELEASED' } });
  await prisma.paymentEvent.update({ where: { id: fixtureId(20) }, data: { processingStatus: 'PROCESSED', processedAt: new Date('2026-01-01T01:00:00Z') } });
  results.prisma = 'PASS: restricted Prisma Client, nested create, RETURNING, upsert, update/delete ACLs, commit/rollback';
  await script('03-verify-runtime-access.sql');
  await snapshot('final-secure');
  assert.deepEqual((await owner.query('SELECT migration_name, checksum, finished_at IS NOT NULL AS finished, rolled_back_at IS NULL AS active FROM public._prisma_migrations')).rows, history);
  results.securityScripts = 'PASS: all four unchanged scripts executed; exact verifier passed before and after tests';
  results.recovery = 'PASS: failed transaction rolled back; secure ACL restored without privileged runtime fallback';
  results.assertions = checks;
} catch (error) {
  results.failure = { phase, code: pgCode(error), assertion: error instanceof assert.AssertionError ? error.message.split('\n')[0] : 'Sanitized test failure; no connection details logged' };
  process.exitCode = 1;
} finally {
  await prisma?.$disconnect(); runtime?.release(); owner?.release();
  try { await cluster.close(); results.cleanup = 'PASS: connections closed; owned disposable cluster, files and credentials removed'; }
  catch { results.cleanup = 'FAILED: owned directory retained; inspect before further execution'; process.exitCode = 1; }
  console.log(JSON.stringify(results, null, 2));
}
