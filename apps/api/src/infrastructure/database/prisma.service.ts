import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';
import { validateDatabaseConnection } from '../../config/database-connection.js';

export function assertRuntimeIdentity(rows: Record<string, unknown>[]): void {
  const row = rows[0];
  const denied = ['superuser', 'inherit', 'create_db', 'create_role', 'replication', 'bypass_rls',
    'has_memberships', 'owns_objects', 'database_create', 'schema_create'];
  if (rows.length !== 1 || !row || row.database_name !== 'postgres' || row.schema_name !== 'public'
    || row.current_role !== 'sellio_runtime' || row.session_role !== 'sellio_runtime'
    || row.can_login !== true || row.upstream_ssl !== true
    || !['TLSv1.2', 'TLSv1.3'].includes(String(row.upstream_version))
    || denied.some(key => row[key] !== false)) {
    throw new Error('Runtime database identity, privileges or upstream TLS are not approved.');
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      // Leave statementNameGenerator unset: unnamed statements work with Supavisor transaction mode.
      adapter: new PrismaPg({
        connectionString: validateDatabaseConnection(config.get<string>('DATABASE_URL'), 'runtime'),
        connectionTimeoutMillis: 10000,
        query_timeout: 10000,
        statement_timeout: 5000,
      }, {
        onPoolError: () => Logger.error('Database pool connection failed.', 'Database'),
        onConnectionError: () => Logger.error('Database connection failed.', 'Database'),
      }),
    });
  }

  // Finish a bounded, read-only identity check before Nest starts listening.
  async onModuleInit(): Promise<void> {
    let checkingIdentity = false;
    try {
      await this.$transaction(async transaction => {
        await transaction.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        await transaction.$executeRawUnsafe("SET LOCAL statement_timeout = '5s'");
        const rows = await transaction.$queryRaw<Record<string, unknown>[]>`
          SELECT current_database()::text AS database_name, current_schema()::text AS schema_name,
            current_user::text AS current_role, session_user::text AS session_role,
            r.rolcanlogin AS can_login, r.rolsuper AS superuser, r.rolinherit AS inherit,
            r.rolcreatedb AS create_db, r.rolcreaterole AS create_role,
            r.rolreplication AS replication, r.rolbypassrls AS bypass_rls,
            EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member = r.oid) AS has_memberships,
            EXISTS (SELECT 1 FROM pg_catalog.pg_shdepend d WHERE d.refobjid = r.oid AND d.deptype = 'o') AS owns_objects,
            pg_catalog.has_database_privilege(r.oid, current_database(), 'CREATE') AS database_create,
            pg_catalog.has_schema_privilege(r.oid, 'public', 'CREATE') AS schema_create,
            s.ssl AS upstream_ssl, s.version::text AS upstream_version
          FROM pg_catalog.pg_roles r
          LEFT JOIN pg_catalog.pg_stat_ssl s ON s.pid = pg_backend_pid()
          WHERE r.rolname = current_user
        `;
        checkingIdentity = true;
        assertRuntimeIdentity(rows);
      }, { maxWait: 10000, timeout: 10000 });
    } catch {
      await this.$disconnect().catch(() => undefined);
      throw new Error(checkingIdentity
        ? 'Runtime database identity, privileges or upstream TLS are not approved.'
        : 'Runtime database startup verification failed. Check credentials, connectivity and trusted TLS configuration.');
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
