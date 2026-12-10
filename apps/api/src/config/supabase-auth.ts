// Public Auth configuration only. The Auth server validates API keys; this screens out privileged keys.
export function validateSupabaseAuth(environment: Record<string, unknown>, databaseUrl: string) {
  let origin: string;
  try {
    if (typeof environment.SUPABASE_URL !== 'string') throw new Error();
    const url = new URL(environment.SUPABASE_URL);
    const reference = decodeURIComponent(new URL(databaseUrl).username).slice('sellio_runtime.'.length);
    if (url.protocol !== 'https:' || url.hostname !== reference + '.supabase.co'
      || url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error();
    origin = url.origin;
  } catch { throw new Error('SUPABASE_URL must be the HTTPS Project URL for the configured database project.'); }
  const key = environment.SUPABASE_PUBLISHABLE_KEY || environment.SUPABASE_ANON_KEY;
  let publicKey = typeof key === 'string' && /^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(key);
  if (!publicKey && typeof key === 'string') {
    try {
      const parts = key.split('.');
      publicKey = parts.length === 3 && JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role === 'anon';
    } catch { publicKey = false; }
  }
  if (!publicKey) throw new Error('A public SUPABASE_PUBLISHABLE_KEY or legacy SUPABASE_ANON_KEY is required; secret/service-role keys are not allowed.');
  return { SUPABASE_URL: origin };
}
