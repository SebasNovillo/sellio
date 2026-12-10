import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { Socket } from 'node:net';
import { dirname, join } from 'node:path';
import { mock, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { readEnvironmentFiles } from '../dist/config/environment-files.js';
import { runtimeConfigurationOptions } from '../dist/config/runtime-environment.js';
import { validateDatabaseConnection } from '../dist/config/database-connection.js';

const apiRoot = fileURLToPath(new URL('../', import.meta.url));
const fixtureRoot = realpathSync(join(apiRoot, '.test-build'));
const runtimeUrl = 'postgresql://sellio_runtime.project-ref:fixture@aws-0.test.pooler.supabase.com:6543/postgres?sslmode=verify-full&sslrootcert=%2Ffixture%2Fca.crt';
const migrationUrl = 'postgresql://postgres.project-ref:fixture@aws-0.test.pooler.supabase.com:5432/postgres?sslmode=require&sslaccept=strict&sslcert=%2Ffixture%2Fca.crt';
const authEnvironment = { SUPABASE_URL: 'https://project-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic-test-key' };
// Never include the inherited process environment in assertion diffs.
const environmentFingerprint = () => createHash('sha256')
  .update(JSON.stringify(Object.entries(process.env).sort(([a], [b]) => a.localeCompare(b))))
  .digest('hex');

function fixture() {
  const directory = mkdtempSync(join(fixtureRoot, 'environment-'));
  return {
    directory,
    write(name: string, value: string) { writeFileSync(join(directory, name), value); },
    close() {
      // Verify the resolved target remains an immediate generated workspace child.
      assert.equal(dirname(realpathSync(directory)), fixtureRoot);
      rmSync(directory, { recursive: true, force: true });
    },
  };
}

test('environment files preserve shell > local > base precedence without process mutation', () => {
  const files = fixture();
  try {
    files.write('.env', 'PORT=4100\nNODE_ENV=test\nDATABASE_URL=base\nDIRECT_URL=base-private\n');
    files.write('.env.local', `PORT=4200\nDATABASE_URL="${runtimeUrl}"\nDIRECT_URL=local-private\n`);
    const shell = { PORT: '4300' };
    const before = environmentFingerprint();
    const values = readEnvironmentFiles(files.directory, ['.env.local', '.env'], ['PORT', 'NODE_ENV', 'DATABASE_URL'], shell);
    assert.deepEqual(values, { PORT: '4300', NODE_ENV: 'test', DATABASE_URL: runtimeUrl });
    assert.deepEqual(shell, { PORT: '4300' });
    assert.equal(environmentFingerprint(), before, 'Process environment must not be mutated.');
    assert.equal(readEnvironmentFiles(files.directory, ['missing'], ['DIRECT_URL'], { DIRECT_URL: '' }).DIRECT_URL, '');
  } finally { files.close(); }
});

test('runtime reads only its own files and never exposes migration files or unknown keys', async () => {
  const files = fixture();
  const connect = mock.method(Socket.prototype, 'connect', () => { throw new Error('TCP prohibited.'); });
  try {
    files.write('.env.local', `DATABASE_URL="${runtimeUrl}"\nUNRECOGNIZED=ignored\nPORT=4100\n`);
    files.write('.env.migrations.local', 'DIRECT_URL=must-not-read\nDATABASE_URL=wrong\n');
    const original = readFileSync(join(files.directory, '.env.local'), 'utf8');
    const before = environmentFingerprint();
    const options = runtimeConfigurationOptions(files.directory, authEnvironment);
    const app = await NestFactory.createApplicationContext({
      module: class ConfigurationHarness {}, imports: [ConfigModule.forRoot(options)],
    }, { logger: false });
    try {
      const configuration = app.get(ConfigService);
      assert.equal(configuration.get('DATABASE_URL'), runtimeUrl);
      assert.equal(configuration.get('PORT'), 4100);
      assert.equal(configuration.get('API_DOCS_ENABLED'), true);
      assert.ok(configuration.get('DIRECT_URL') === undefined, 'Migration URL must not be available.');
      assert.ok(configuration.get('DATABASE_MIGRATION_URL') === undefined, 'Legacy migration URL must not be available.');
      assert.equal(configuration.get('UNRECOGNIZED'), undefined);
      assert.equal(options.skipProcessEnv, true);
      assert.equal(environmentFingerprint(), before, 'Process environment must not be mutated.');
      assert.equal(readFileSync(join(files.directory, '.env.local'), 'utf8'), original);
      assert.equal(connect.mock.callCount(), 0);
    } finally { await app.close(); }
  } finally { connect.mock.restore(); files.close(); }
});

test('runtime refuses inherited migration secrets with a sanitized startup error', () => {
  const secret = 'synthetic-sensitive-value';
  for (const key of ['DIRECT_URL', 'DATABASE_MIGRATION_URL', 'PGPASSWORD']) {
    assert.throws(() => runtimeConfigurationOptions(fixtureRoot, { [key]: secret }), error => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'Migration credentials must not be supplied to the API process.');
      assert.equal(error.message.includes(secret), false);
      return true;
    });
  }
});

test('runtime refuses migration credentials in either runtime file even when a shell value overrides them', () => {
  for (const filename of ['.env.local', '.env']) {
    const files = fixture();
    try {
      files.write(filename, 'DIRECT_URL=synthetic-private\n');
      assert.throws(() => runtimeConfigurationOptions(files.directory, { DATABASE_URL: runtimeUrl }), /another connection context/);
    } finally { files.close(); }
  }
  const files = fixture();
  try {
    files.write('.env.migrations.local', `DIRECT_URL=${migrationUrl}\n`);
    assert.throws(() => runtimeConfigurationOptions(files.directory, {}), /DATABASE_URL requires/);
    assert.throws(() => runtimeConfigurationOptions(files.directory, { DATABASE_URL: '' }), /DATABASE_URL requires/);
  } finally { files.close(); }
});

test('connection policies reject owner fallback, credential substitution and TLS/routing overrides safely', () => {
  assert.equal(validateDatabaseConnection(runtimeUrl, 'runtime'), runtimeUrl);
  assert.equal(validateDatabaseConnection(migrationUrl, 'migration'), migrationUrl);
  for (const bad of [
    migrationUrl, runtimeUrl.replace('sellio_runtime.', 'postgres.'), runtimeUrl.replace(':6543', ':5432'),
    runtimeUrl.replace('/postgres?', '/wrong?'), runtimeUrl.replace('sslmode=verify-full', 'sslmode=require'),
    runtimeUrl.replace('&sslrootcert=%2Ffixture%2Fca.crt', ''), runtimeUrl + '&sslmode=no-verify',
    runtimeUrl + '&ssl=false', runtimeUrl + '&user=postgres', runtimeUrl + '&uselibpqcompat=true',
    runtimeUrl.replace(':fixture@', ':REPLACE_WITH_KEEPASSXC_RUNTIME_PASSWORD@'),
  ]) assert.throws(() => validateDatabaseConnection(bad, 'runtime'), error => {
    assert.ok(error instanceof Error);
    assert.equal(error.message.includes(bad), false);
    return true;
  });
  for (const bad of [runtimeUrl, migrationUrl.replace('&sslaccept=strict', ''), undefined, '']) {
    assert.throws(() => validateDatabaseConnection(bad, 'migration'), /DIRECT_URL requires/);
  }
});

test('runtime applies production defaults and preserves strict TLS URL bytes', async () => {
  const options = runtimeConfigurationOptions(fixtureRoot, { NODE_ENV: 'production', DATABASE_URL: runtimeUrl, ...authEnvironment });
  assert.equal(options.ignoreEnvFile, true);
  assert.equal(options.ignoreEnvVars, true);
  const factory = options.load?.[0];
  assert.equal(typeof factory, 'function');
  if (typeof factory !== 'function') throw new Error('Missing runtime configuration factory.');
  const values = await factory();
  assert.equal(values.DATABASE_URL, runtimeUrl);
  assert.equal(values.API_DOCS_ENABLED, false);
  assert.equal(values.DIRECT_URL, undefined);
});

test('default and explicit migration CLI configurations use isolated files and reject missing or runtime credentials', () => {
  const files = fixture();
  try {
    copyFileSync(join(apiRoot, 'prisma.migrations.config.ts'), join(files.directory, 'prisma.migrations.config.ts'));
    copyFileSync(join(apiRoot, 'prisma.config.ts'), join(files.directory, 'prisma.config.ts'));
    mkdirSync(join(files.directory, 'src/config'), { recursive: true });
    copyFileSync(join(apiRoot, 'src/config/environment-files.ts'), join(files.directory, 'src/config/environment-files.ts'));
    copyFileSync(join(apiRoot, 'src/config/database-connection.ts'), join(files.directory, 'src/config/database-connection.ts'));
    files.write('.env.local', `DIRECT_URL=runtime-private\nDATABASE_URL=${runtimeUrl}\n`);
    files.write('.env', 'DIRECT_URL=base-runtime-private\n');
    function load(environment: NodeJS.ProcessEnv, config = 'prisma.config.ts'): { url?: string; error?: string } {
      const configUrl = pathToFileURL(join(files.directory, config)).href;
      const child = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', `
        import { Socket } from 'node:net';
        Socket.prototype.connect = () => { throw new Error('TCP prohibited.'); };
        try {
          const { default: config } = await import(${JSON.stringify(configUrl)});
          process.stdout.write(JSON.stringify({ url: config.datasource.url }));
        } catch (error) { process.stdout.write(JSON.stringify({ error: error.message })); }
      `], { encoding: 'utf8', timeout: 10000, env: {
        ...process.env, DIRECT_URL: '', DATABASE_URL: runtimeUrl, DATABASE_MIGRATION_URL: 'legacy-private', ...environment,
      } });
      assert.equal(child.status, 0, 'Offline migration config subprocess must succeed.');
      return JSON.parse(child.stdout) as { url?: string; error?: string };
    }
    assert.match(load({}).error ?? '', /DIRECT_URL requires/);
    files.write('.env.migrations', `DIRECT_URL=${migrationUrl.replace('project-ref', 'base-ref')}\n`);
    files.write('.env.migrations.local', `DIRECT_URL=${migrationUrl}\n`);
    // Remove the inherited override in this test to exercise file precedence.
    assert.equal(load({ DIRECT_URL: undefined }).url, migrationUrl);
    assert.equal(load({ DIRECT_URL: undefined }, 'prisma.migrations.config.ts').url, migrationUrl);
    const shellUrl = migrationUrl.replace('project-ref', 'shell-ref');
    assert.equal(load({ DIRECT_URL: shellUrl }).url, shellUrl);
    assert.match(load({ DIRECT_URL: '' }).error ?? '', /DIRECT_URL requires/);
    assert.match(load({ DIRECT_URL: runtimeUrl }).error ?? '', /DIRECT_URL requires/);
    files.write('.env.migrations.local', `DIRECT_URL=${migrationUrl}\nDATABASE_URL=${runtimeUrl}\n`);
    assert.match(load({ DIRECT_URL: undefined }).error ?? '', /another connection context/);
  } finally { files.close(); }
});
