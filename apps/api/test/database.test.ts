import assert from 'node:assert/strict';
import { Socket } from 'node:net';
import { mock, test } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { validateEnvironment } from '../dist/config/environment.js';
import { assertRuntimeIdentity, PrismaService } from '../dist/infrastructure/database/prisma.service.js';
import { Prisma } from '../dist/generated/prisma/client.js';
import * as enums from '../dist/generated/prisma/enums.js';

const runtimeUrl = 'postgresql://sellio_runtime.project-ref:fixture@aws-0.test.pooler.supabase.com:6543/postgres?sslmode=verify-full&sslrootcert=%2Ffixture%2Fca.crt';
const authEnvironment = { SUPABASE_URL: 'https://project-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic-test-key' };
const identity = {
  database_name: 'postgres', schema_name: 'public', current_role: 'sellio_runtime', session_role: 'sellio_runtime',
  can_login: true, superuser: false, inherit: false, create_db: false, create_role: false,
  replication: false, bypass_rls: false, has_memberships: false, owns_objects: false,
  database_create: false, schema_create: false, upstream_ssl: true, upstream_version: 'TLSv1.3',
};

test('the generated client exposes all 22 domain models and 13 enums', () => {
  assert.deepEqual(Object.values(Prisma.ModelName).sort(), [
    'User', 'Address', 'Brand', 'Category', 'Product', 'ProductCategory', 'ProductImage',
    'ProductOption', 'ProductOptionValue', 'ProductVariant', 'VariantOptionValue',
    'InventoryItem', 'InventoryReservation', 'InventoryMovement', 'Cart', 'CartItem',
    'CheckoutAttempt', 'Order', 'OrderItem', 'OrderAddress', 'Payment', 'PaymentEvent',
  ].sort());
  assert.equal(Object.keys(enums).length, 13);
});

test('database configuration rejects invalid URLs without exposing credentials', () => {
  for (const value of [undefined, '', 'https://example.test', 123]) {
    assert.throws(() => validateEnvironment({ DATABASE_URL: value }), /DATABASE_URL requires/);
  }
  assert.deepEqual(validateEnvironment({ DATABASE_URL: runtimeUrl, ...authEnvironment }), {
    DATABASE_URL: runtimeUrl,
    ...authEnvironment,
    PORT: 4000,
    NODE_ENV: 'development',
    API_DOCS_ENABLED: true,
  });
});

test('Prisma infrastructure constructs and shuts down without any TCP connection', async () => {
  const connect = mock.method(Socket.prototype, 'connect', () => {
    throw new Error('This offline test must never open a connection.');
  });
  try {
    const prisma = new PrismaService(new ConfigService({
      DATABASE_URL: runtimeUrl,
    }));
    await prisma.onModuleDestroy();
    assert.equal(connect.mock.callCount(), 0);
    assert.throws(() => new PrismaService(new ConfigService({
      DIRECT_URL: 'postgresql://placeholder:placeholder@127.0.0.1:2/sellio',
    })), /DATABASE_URL/);
  } finally {
    connect.mock.restore();
  }
});

test('runtime identity rejects owner sessions, privileged roles, wrong targets and missing upstream TLS', () => {
  assert.doesNotThrow(() => assertRuntimeIdentity([identity]));
  for (const [key, value] of Object.entries({
    database_name: 'another_database', schema_name: 'auth', current_role: 'postgres', session_role: 'postgres',
    can_login: false, superuser: true, inherit: true, create_db: true, create_role: true,
    replication: true, bypass_rls: true, has_memberships: true, owns_objects: true,
    database_create: true, schema_create: true, upstream_ssl: false, upstream_version: null,
  })) assert.throws(() => assertRuntimeIdentity([{ ...identity, [key]: value }]), /not approved/);
  assert.throws(() => assertRuntimeIdentity([]), /not approved/);
  assert.throws(() => assertRuntimeIdentity([identity, identity]), /not approved/);
});

test('startup runs read-only verification and closes pools on a rejected identity or driver failure', async () => {
  const connect = mock.method(Socket.prototype, 'connect', () => { throw new Error('TCP prohibited.'); });
  try {
    for (const scenario of ['valid', 'wrong-role', 'driver-error']) {
      const statements: string[] = [];
      let disconnected = 0;
      const transaction = {
        $executeRawUnsafe: async (sql: string) => { statements.push(sql); return 0; },
        $queryRaw: async () => {
          if (scenario === 'driver-error') throw new Error('synthetic-sensitive-driver-payload');
          return [{ ...identity, current_role: scenario === 'wrong-role' ? 'postgres' : 'sellio_runtime' }];
        },
      };
      // Prisma exposes these methods through a proxy, so test the lifecycle against its contract.
      const client = {
        $transaction: async (operation: (tx: unknown) => Promise<unknown>) => operation(transaction),
        $disconnect: async () => { disconnected++; },
      } as unknown as PrismaService;
      const initialize = () => PrismaService.prototype.onModuleInit.call(client);
      try {
        if (scenario === 'valid') await initialize();
        else await assert.rejects(initialize, error => {
          assert.ok(error instanceof Error);
          assert.match(error.message, /Runtime database/);
          assert.equal(error.message.includes('synthetic-sensitive'), false);
          return true;
        });
        assert.equal(statements[0], 'SET TRANSACTION READ ONLY');
        assert.equal(disconnected, scenario === 'valid' ? 0 : 1);
      } finally { await PrismaService.prototype.onModuleDestroy.call(client); }
    }
    assert.equal(connect.mock.callCount(), 0);
  } finally { connect.mock.restore(); }
});

test('the pinned PostgreSQL adapter sends unnamed queries for transaction pooler compatibility', async () => {
  const connect = mock.method(Socket.prototype, 'connect', () => {
    throw new Error('This offline test must never open a connection.');
  });
  const adapter = await new PrismaPg({
    connectionString: 'postgresql://placeholder:placeholder@127.0.0.1:1/sellio',
  }).connect();
  const query = mock.method(adapter.underlyingDriver(), 'query', (...args: unknown[]) => {
    assert.equal((args[0] as { name?: string }).name, undefined);
    return Promise.resolve({ rows: [], fields: [], rowCount: 0 });
  });
  try {
    await adapter.queryRaw({ sql: 'SELECT 1', args: [], argTypes: [] });
    assert.equal(query.mock.callCount(), 1);
    assert.equal(connect.mock.callCount(), 0);
  } finally {
    query.mock.restore();
    await adapter.dispose();
    connect.mock.restore();
  }
});
