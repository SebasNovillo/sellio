import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';

export const apiRoot = fileURLToPath(new URL('../', import.meta.url));
const privateRoot = join(apiRoot, '.security-snapshots');
export const identifier = (value: string) => '"' + value.replaceAll('"', '""') + '"';
export const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";

// Never inherit database variables, .env loading, PG service files or NODE_OPTIONS.
export function isolatedChildEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(PATH|SYSTEMROOT|WINDIR|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|COMSPEC|PATHEXT|SYSTEMDRIVE)$/i.test(key)));
}

export class IsolatedCluster {
  readonly marker = 'sellio_security_' + randomBytes(16).toString('hex');
  readonly password = randomBytes(32).toString('hex');
  readonly runtimePassword = randomBytes(32).toString('hex');
  readonly directory: string;
  readonly data: string;
  port = 0;
  private startAttempted = false;
  private adapters: Awaited<ReturnType<PrismaPg['connect']>>[] = [];

  constructor(readonly binaryDirectory: string) {
    mkdirSync(privateRoot, { recursive: true });
    this.directory = mkdtempSync(join(privateRoot, 'isolated-'));
    this.data = join(this.directory, 'data');
    writeFileSync(join(this.directory, 'owner-marker'), this.marker);
  }

  private executable(name: string) { return join(this.binaryDirectory, name + (process.platform === 'win32' ? '.exe' : '')); }
  private command(name: string, args: string[], timeout = 30000) {
    const result = spawnSync(this.executable(name), args, {
      cwd: this.directory, env: isolatedChildEnvironment(), windowsHide: true,
      timeout, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
    });
    // Never attach child output/errors: they may contain generated connection strings.
    assert.equal(result.status, 0, `Isolated ${name} failed; private diagnostics remain in the owned test directory.`);
    return result.stdout;
  }

  async start() {
    assert.match(this.command('postgres', ['--version']), /PostgreSQL\) 17\./);
    const server = createServer();
    await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    this.port = address.port;
    await new Promise<void>((ok, fail) => server.close(error => error ? fail(error) : ok()));
    const passwordFile = join(this.directory, 'init-password');
    writeFileSync(passwordFile, this.password, { mode: 0o600 });
    this.command('initdb', ['-D', this.data, '-U', 'postgres', '--encoding=UTF8', '--locale=C', '--auth=scram-sha-256', '--pwfile=' + passwordFile]);
    rmSync(passwordFile);
    writeFileSync(join(this.data, 'pg_hba.conf'), 'host all all 127.0.0.1/32 scram-sha-256\nhost all all 0.0.0.0/0 reject\nhost all all ::0/0 reject\n');
    // Local-only transport is deliberately separate from unchanged Supabase TLS configuration.
    writeFileSync(join(this.data, 'postgresql.auto.conf'), [
      "listen_addresses = '127.0.0.1'", `port = ${this.port}`, `cluster_name = '${this.marker}'`,
      'ssl = off', "statement_timeout = '5s'", "lock_timeout = '2s'",
      "idle_in_transaction_session_timeout = '10s'", "log_statement = 'none'",
      'log_min_error_statement = panic', "log_min_messages = 'panic'",
    ].join('\n') + '\n');
    this.startAttempted = true;
    this.command('pg_ctl', ['start', '-D', this.data, '-l', join(this.directory, 'postgres.log'), '-w', '-t', '15']);
  }

  url(role = 'postgres') {
    assert.ok(this.port > 0);
    return `postgresql://${role}:${role === 'postgres' ? this.password : this.runtimePassword}@127.0.0.1:${this.port}/postgres`;
  }

  async connection(role = 'postgres') {
    const url = new URL(this.url(role));
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(Number(url.port), this.port);
    assert.equal(url.pathname, '/postgres');
    const adapter = await new PrismaPg({ connectionString: url.href, max: 1, connectionTimeoutMillis: 5000, query_timeout: 10000 }).connect();
    this.adapters.push(adapter);
    const client = await adapter.underlyingDriver().connect();
    try {
      const identity = (await client.query("SELECT current_setting('cluster_name') AS marker, current_database() AS db, host(inet_server_addr()) AS host, inet_server_port() AS port, current_user AS role")).rows[0];
      assert.equal(identity.marker, this.marker, 'Disposable cluster marker must match.');
      assert.equal(identity.db, 'postgres', 'Disposable database must match.');
      assert.equal(identity.host, '127.0.0.1', 'Server must be on loopback.');
      assert.equal(Number(identity.port), this.port, 'Disposable server port must match.');
      assert.equal(identity.role, role, 'Authenticated role must match.');
      if (role === 'postgres') {
        const actual = (await client.query("SELECT current_setting('data_directory') AS path")).rows[0].path as string;
        assert.equal(realpathSync(actual), realpathSync(this.data));
      }
      return client;
    } catch (error) { client.release(); throw error; }
  }

  async migrate() {
    const owner = await this.connection(); owner.release();
    const config = join(this.directory, 'prisma.isolated.config.ts');
    writeFileSync(config, `import { defineConfig } from 'prisma/config';\nexport default defineConfig({schema:${JSON.stringify(join(apiRoot, 'prisma/schema.prisma'))},migrations:{path:${JSON.stringify(join(apiRoot, 'prisma/migrations'))}},datasource:{url:process.env.ISOLATED_TEST_URL}});\n`);
    const result = spawnSync(process.execPath, [join(apiRoot, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', config], {
      cwd: apiRoot, env: { ...isolatedChildEnvironment(), ISOLATED_TEST_URL: this.url(), PGCONNECT_TIMEOUT: '5' },
      encoding: 'utf8', timeout: 45000, windowsHide: true,
    });
    assert.equal(result.status, 0, 'Pinned Prisma isolated migration deployment failed (output suppressed).');
  }

  async close() {
    for (const adapter of this.adapters) await adapter.dispose();
    assert.equal(readFileSync(join(this.directory, 'owner-marker'), 'utf8'), this.marker);
    assert.equal(dirname(realpathSync(this.directory)), realpathSync(privateRoot));
    assert.equal(resolve(this.directory), realpathSync(this.directory));
    if (this.startAttempted && existsSync(join(this.data, 'postmaster.pid'))) {
      // Explicit data-directory target; never stop a service or an unrelated cluster.
      this.command('pg_ctl', ['stop', '-D', this.data, '-m', 'fast', '-w', '-t', '15']);
    }
    assert.ok(!existsSync(join(this.data, 'postmaster.pid')), 'Disposable server must stop before removal.');
    rmSync(this.directory, { recursive: true, force: true });
  }
}
