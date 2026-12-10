import { isAbsolute, win32 } from 'node:path';

export type DatabaseContext = 'runtime' | 'migration';

// Validate routing before a driver can interpret URL overrides. Never include input in errors.
export function validateDatabaseConnection(value: unknown, context: DatabaseContext): string {
  try {
    if (typeof value !== 'string' || !value.trim()) throw new Error();
    const url = new URL(value);
    const runtime = context === 'runtime';
    const role = runtime ? 'sellio_runtime' : 'postgres';
    const username = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)
      || !url.hostname.endsWith('.pooler.supabase.com')
      || url.port !== (runtime ? '6543' : '5432') || url.pathname !== '/postgres'
      || !new RegExp(`^${role}\\.[a-z0-9-]+$`).test(username)
      || !password || /[<>]|REPLACE_WITH|ENTER_RUNTIME_PASSWORD/.test(password) || url.hash) {
      throw new Error();
    }
    const allowed = runtime
      ? ['sslmode', 'sslrootcert', 'pgbouncer']
      : ['sslmode', 'sslaccept', 'sslcert', 'schema'];
    for (const key of url.searchParams.keys()) {
      if (!allowed.includes(key) || url.searchParams.getAll(key).length !== 1) throw new Error();
    }
    const caPath = url.searchParams.get(runtime ? 'sslrootcert' : 'sslcert');
    if (!caPath || !(isAbsolute(caPath) || win32.isAbsolute(caPath))
      || url.searchParams.get('sslmode') !== (runtime ? 'verify-full' : 'require')
      || (!runtime && url.searchParams.get('sslaccept') !== 'strict')
      || (url.searchParams.has('schema') && url.searchParams.get('schema') !== 'public')
      || (url.searchParams.has('pgbouncer') && url.searchParams.get('pgbouncer') !== 'true')) {
      throw new Error();
    }
    return value;
  } catch {
    throw new Error(context === 'runtime'
      ? 'DATABASE_URL requires sellio_runtime on the shared transaction pooler (6543/postgres), a password, and verify-full with an absolute trusted CA path.'
      : 'DIRECT_URL requires postgres on the shared session pooler (5432/postgres), a password, and strict verified CLI TLS with an absolute trusted CA path.');
  }
}
