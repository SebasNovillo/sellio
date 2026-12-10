import { fileURLToPath } from 'node:url';
import { defineConfig } from 'prisma/config';
import { readEnvironmentFiles } from './src/config/environment-files.ts';
import { validateDatabaseConnection } from './src/config/database-connection.ts';

// Active default CLI entry point; administrative credentials are isolated from runtime files.
// Never reads the API's .env / .env.local and never falls back to DATABASE_URL.
const environment = readEnvironmentFiles(
  fileURLToPath(new URL('./', import.meta.url)),
  ['.env.migrations.local', '.env.migrations'],
  ['DIRECT_URL'],
  process.env,
  ['DATABASE_URL', 'DATABASE_MIGRATION_URL'],
);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: validateDatabaseConnection(environment.DIRECT_URL, 'migration') },
});
