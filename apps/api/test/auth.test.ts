import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify, SignJWT, type JWK } from 'jose';
import { AuthModule } from '../dist/auth/auth.module.js';
import { AuthService } from '../dist/auth/auth.service.js';
import { Roles } from '../dist/auth/auth.decorators.js';
import { HealthModule } from '../dist/health/health.module.js';
import { PrismaService } from '../dist/infrastructure/database/prisma.service.js';
import { UsersService } from '../dist/users/users.service.js';
import { validateSupabaseAuth } from '../dist/config/supabase-auth.js';
import type { AuthenticatedUser } from '../dist/auth/authenticated-user.js';

const configuration = {
  SUPABASE_URL: 'https://project-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic-test-key',
};
const subject = '00000000-0000-4000-8000-000000000101';
const secondSubject = '00000000-0000-4000-8000-000000000102';
const session = '00000000-0000-4000-8000-000000000201';
const issuer = configuration.SUPABASE_URL + '/auth/v1';
const es = await generateKeyPair('ES256');
const rsa = await generateKeyPair('RS256');
const hmac = crypto.getRandomValues(new Uint8Array(32));
const initialKeys: JWK[] = [
  { ...await exportJWK(es.publicKey), kid: 'es-1', alg: 'ES256' },
  { ...await exportJWK(rsa.publicKey), kid: 'rsa-1', alg: 'RS256' },
];
let publicKeys = initialKeys;
let remoteState = 'active';
let authCalls = 0;

async function token(overrides: Record<string, unknown> = {}, algorithm = 'ES256', key = es.privateKey, kid = 'es-1') {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: issuer, aud: 'authenticated', sub: subject, session_id: session,
    role: 'authenticated', iat: now, exp: now + 120, is_anonymous: false, ...overrides };
  return new SignJWT(payload).setProtectedHeader({ alg: algorithm, typ: 'JWT', ...(algorithm === 'HS256' ? {} : { kid }) })
    .sign(algorithm === 'HS256' ? hmac : key);
}

class MemoryUsers {
  records = new Map<string, AuthenticatedUser>();
  createAttempts = 0;
  fail = false;
  user = {
    findUnique: async ({ where }: { where: { authId: string } }) => this.records.get(where.authId) ?? null,
    create: async ({ data }: { data: { authId: string; email: string; role: 'CUSTOMER' } }) => {
      this.createAttempts++;
      assert.equal(data.role, 'CUSTOMER');
      if (this.fail) throw new Error('synthetic-sensitive-driver-payload');
      if (this.records.has(data.authId)) throw { code: 'P2002' };
      const user: AuthenticatedUser = {
        ...data, id: `10000000-0000-4000-8000-${this.createAttempts.toString().padStart(12, '0')}`,
        firstName: null, lastName: null, createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'),
      };
      this.records.set(data.authId, user);
      return user;
    },
    update: async ({ where, data }: { where: { id: string; authId: string }; data: Record<string, unknown> }) => {
      const user = this.records.get(where.authId);
      if (!user || user.id !== where.id) throw { code: 'P2025' };
      assert.ok(Object.keys(data).every(key => key === 'firstName' || key === 'lastName'));
      const updated = { ...user, ...data, updatedAt: new Date() } as AuthenticatedUser;
      this.records.set(where.authId, updated);
      return updated;
    },
  };
  clear() { this.records.clear(); this.createAttempts = 0; this.fail = false; }
}

@Controller('authorization-probe')
class AuthorizationProbe {
  @Get('staff') @Roles('MANAGER', 'ADMIN') staff() { return { allowed: true }; }
  @Get('admin') @Roles('ADMIN') admin() { return { allowed: true }; }
  @Get('unannotated') unannotated() { return { allowed: true }; }
}

const database = new MemoryUsers();
let app: INestApplication;
let origin: string;
const realFetch = globalThis.fetch;
const fetchMock = mock.method(globalThis, 'fetch', async (...args: Parameters<typeof fetch>) => {
  const [input, init] = args;
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('http://127.0.0.1:')) return realFetch(...args);
  if (url === issuer + '/.well-known/jwks.json') return Response.json({ keys: publicKeys });
  assert.equal(url, issuer + '/user', 'Only the synthetic Auth origin may be contacted.');
  authCalls++;
  if (remoteState === 'outage') return Response.json({}, { status: 503 });
  if (remoteState === 'revoked') return Response.json({}, { status: 401 });
  const bearer = new Headers(init?.headers).get('authorization')?.slice('Bearer '.length);
  if (!bearer) return Response.json({}, { status: 401 });
  let claims;
  try {
    const algorithm = JSON.parse(Buffer.from(bearer.split('.')[0], 'base64url').toString('utf8')).alg;
    claims = (await jwtVerify(bearer, algorithm === 'HS256' ? hmac : createLocalJWKSet({ keys: publicKeys }), {
      issuer, audience: 'authenticated', algorithms: ['ES256', 'RS256', 'HS256'],
    })).payload;
  } catch { return Response.json({}, { status: 401 }); }
  return Response.json({ id: remoteState === 'mismatch' ? secondSubject : claims.sub,
    email: remoteState === 'no-email' ? undefined : 'customer@isolated.invalid',
    is_anonymous: remoteState === 'anonymous',
    banned_until: remoteState === 'banned' ? '2099-01-01T00:00:00Z' : null,
    deleted_at: remoteState === 'deleted' ? '2026-01-01T00:00:00Z' : null,
    user_metadata: { role: 'ADMIN' }, app_metadata: { role: 'ADMIN' },
  });
});

before(async () => {
  const module = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, ignoreEnvVars: true,
      skipProcessEnv: true, load: [() => configuration] }), AuthModule, HealthModule],
    controllers: [AuthorizationProbe],
  }).overrideProvider(PrismaService).useValue(database).compile();
  app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build()));
  await app.listen(0, '127.0.0.1');
  origin = await app.getUrl();
});

after(async () => { await app?.close(); fetchMock.mock.restore(); });

async function request(route: string, accessToken?: string, body?: unknown) {
  const response = await fetch(origin + route, {
    method: body === undefined ? 'GET' : 'PATCH', headers: {
      ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() as Record<string, unknown> };
}

test('HTTP health stays public; missing, malformed, opaque and unsupported tokens are uniformly rejected', async () => {
  database.clear();
  assert.equal((await request('/api/health')).response.status, 200);
  for (const route of ['/api/auth/me', '/api/users/me']) {
    const result = await request(route);
    assert.equal(result.response.status, 401);
    assert.equal(result.body.message, 'Unauthorized');
  }
  for (const header of ['Basic abc', 'Bearer opaque-refresh-token', 'Bearer a.b.c', 'Bearer a.b.c,other', 'Bearer  a.b.c']) {
    const response = await fetch(origin + '/api/auth/me', { headers: { Authorization: header } });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).message, 'Unauthorized');
  }
  assert.equal(database.records.size, 0);
});

test('real ES256 and RS256 signatures authenticate, provision only CUSTOMER and return safe DTOs', async () => {
  database.clear();
  for (const accessToken of [await token({ user_metadata: { role: 'ADMIN' }, app_metadata: { role: 'ADMIN' } }),
    await token({ sub: secondSubject }, 'RS256', rsa.privateKey, 'rsa-1')]) {
    const result = await request('/api/auth/me', accessToken);
    assert.equal(result.response.status, 200);
    assert.equal(result.body.role, 'CUSTOMER');
    assert.equal(result.response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Object.keys(result.body).sort(), ['id', 'email', 'firstName', 'lastName', 'role', 'createdAt', 'updatedAt'].sort());
    assert.equal(JSON.stringify(result.body).includes(accessToken), false);
  }
  assert.equal(database.records.size, 2);
});

test('invalid signatures, expired/future tokens, wrong scopes and missing required claims never provision profiles', async () => {
  database.clear();
  const now = Math.floor(Date.now() / 1000);
  const invalid = [await token({ exp: now - 1, iat: now - 100 }), await token({ nbf: now + 60 }),
    await token({ iat: now + 100 }), await token({ iss: 'https://wrong.invalid/auth/v1' }),
    await token({ aud: 'wrong' }), await token({ aud: ['authenticated', 'service_role'] }),
    await token({ sub: 'not-a-uuid' }), await token({ session_id: undefined }),
    await token({ role: 'service_role' }), await token({ is_anonymous: true }), await token({ exp: undefined })];
  const forgedKey = await generateKeyPair('ES256');
  invalid.push(await token({}, 'ES256', forgedKey.privateKey));
  for (const accessToken of invalid) assert.equal((await request('/api/auth/me', accessToken)).response.status, 401);
  assert.equal(database.records.size, 0);
});

test('HS256 is authenticated by the authoritative Auth endpoint; a forged HMAC signature is rejected', async () => {
  database.clear();
  const accessToken = await token({}, 'HS256');
  const calls = authCalls;
  assert.equal((await request('/api/auth/me', accessToken)).response.status, 200);
  assert.ok(authCalls > calls);
  database.clear();
  const parts = accessToken.split('.');
  parts[2] = (parts[2][0] === 'a' ? 'b' : 'a') + parts[2].slice(1);
  assert.equal((await request('/api/auth/me', parts.join('.'))).response.status, 401);
  assert.equal(database.records.size, 0);
});

test('current Auth rejection, banned/deleted/anonymous users and mismatched identities fail closed', async () => {
  const accessToken = await token();
  try {
    for (const state of ['revoked', 'banned', 'deleted', 'anonymous', 'mismatch', 'no-email']) {
      database.clear(); remoteState = state;
      assert.equal((await request('/api/auth/me', accessToken)).response.status, 401);
      assert.equal(database.records.size, 0);
    }
    remoteState = 'outage';
    assert.equal((await request('/api/auth/me', accessToken)).response.status, 503);
  } finally { remoteState = 'active'; }
});

test('idempotent and simultaneous provisioning converges on authId and never merges users by email', async () => {
  database.clear();
  const users = app.get(UsersService);
  const values = await Promise.all(Array.from({ length: 20 }, () => users.resolve({ authId: subject, email: 'same@isolated.invalid' })));
  assert.equal(database.records.size, 1);
  assert.equal(new Set(values.map(value => value.id)).size, 1);
  assert.ok(database.createAttempts > 1, 'The test must exercise unique-conflict recovery.');
  await users.resolve({ authId: secondSubject, email: 'same@isolated.invalid' });
  assert.equal(database.records.size, 2);
  const accessToken = await token();
  const profiles = await Promise.all(Array.from({ length: 8 }, () => request('/api/auth/me', accessToken)));
  assert.ok(profiles.every(value => value.response.status === 200));
  assert.equal(database.records.size, 2);
});

test('RBAC uses fresh database roles, denies unspecified permissions and ignores token metadata', async () => {
  database.clear();
  const accessToken = await token({ user_metadata: { role: 'ADMIN' }, app_metadata: { role: 'ADMIN' } });
  assert.equal((await request('/api/authorization-probe/staff')).response.status, 401);
  assert.equal((await request('/api/authorization-probe/admin', accessToken)).response.status, 403);
  const user = database.records.get(subject)!;
  database.records.set(subject, { ...user, role: 'MANAGER' });
  assert.equal((await request('/api/authorization-probe/staff', accessToken)).response.status, 200);
  assert.equal((await request('/api/authorization-probe/admin', accessToken)).response.status, 403);
  database.records.set(subject, { ...user, role: 'ADMIN' });
  assert.equal((await request('/api/authorization-probe/admin', accessToken)).response.status, 200);
  database.records.set(subject, { ...user, role: 'CUSTOMER' });
  assert.equal((await request('/api/authorization-probe/admin', accessToken)).response.status, 403);
  assert.equal((await request('/api/authorization-probe/unannotated', accessToken)).response.status, 403);
});

test('PATCH validates an explicit field allowlist, preserves roles/identity and prevents cross-user access', async () => {
  database.clear();
  const accessToken = await token();
  const otherToken = await token({ sub: secondSubject });
  await request('/api/auth/me', accessToken); await request('/api/auth/me', otherToken);
  const other = database.records.get(secondSubject)!;
  for (const body of [{ role: 'ADMIN' }, { id: other.id }, { authId: secondSubject }, { email: 'other@isolated.invalid' },
    { status: 'ACTIVE' }, { createdAt: 'fake' }, { firstName: 'OK', role: 'ADMIN' }, {}, [], { firstName: '' },
    { lastName: 42 }, { firstName: 'x'.repeat(101) }, { firstName: 'a\nb' }]) {
    assert.equal((await request('/api/users/me', accessToken, body)).response.status, 400);
  }
  const updated = await request('/api/users/me?userId=' + other.id, accessToken, { firstName: '  Alice  ', lastName: null });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.body.firstName, 'Alice');
  assert.equal(updated.body.role, 'CUSTOMER');
  assert.equal(database.records.get(secondSubject)!.firstName, null);
  assert.equal((await request('/api/users/me?userId=' + other.id, accessToken)).body.id, updated.body.id);
  assert.equal((await request('/api/users/' + other.id, accessToken)).response.status, 404);
  const own = database.records.get(subject)!;
  await assert.rejects(() => app.get(UsersService).update({ ...own, id: other.id }, { firstName: 'Not allowed' }));
});

test('profile driver failures return a sanitized service error without a privileged fallback', async () => {
  database.clear(); database.fail = true;
  try {
    const result = await request('/api/auth/me', await token());
    assert.equal(result.response.status, 503);
    assert.equal(JSON.stringify(result.body).includes('synthetic-sensitive'), false);
  } finally { database.fail = false; }
});

test('Swagger documents bearer authentication, all profile routes and protected-field rejection', async () => {
  const document = await (await fetch(origin + '/api/docs-json')).json();
  assert.ok(document.components.securitySchemes.bearer);
  assert.ok(document.paths['/api/auth/me'].get.security);
  assert.ok(document.paths['/api/users/me'].get);
  assert.equal(document.paths['/api/users/me'].patch.requestBody.content['application/json'].schema.additionalProperties, false);
  assert.equal(document.paths['/api/users/me'].patch.requestBody.content['application/json'].schema.properties.role, undefined);
});

test('JWKS rotation discovers a newly published key after the bounded cooldown', async () => {
  const rotating = new AuthService(new ConfigService(configuration));
  await rotating.verifyAccessToken(await token());
  const next = await generateKeyPair('ES256');
  const nextPublic = { ...await exportJWK(next.publicKey), kid: 'es-2', alg: 'ES256' };
  const now = Date.now();
  const clock = mock.method(Date, 'now', () => now + 31000);
  publicKeys = [nextPublic];
  try {
    assert.equal((await rotating.verifyAccessToken(await token({}, 'ES256', next.privateKey, 'es-2'))).authId, subject);
  } finally { clock.mock.restore(); publicKeys = initialKeys; }
});

test('public Auth configuration rejects missing, cross-project and privileged API credentials', () => {
  const databaseUrl = 'postgresql://sellio_runtime.project-ref:fixture@aws-0.test.pooler.supabase.com:6543/postgres';
  assert.equal(validateSupabaseAuth(configuration, databaseUrl).SUPABASE_URL, configuration.SUPABASE_URL);
  const legacyKey = (role: string) => ['synthetic', Buffer.from(JSON.stringify({ role })).toString('base64url'), 'synthetic'].join('.');
  assert.equal(validateSupabaseAuth({ SUPABASE_URL: configuration.SUPABASE_URL,
    SUPABASE_ANON_KEY: legacyKey('anon') }, databaseUrl).SUPABASE_URL, configuration.SUPABASE_URL);
  for (const invalid of [{}, { ...configuration, SUPABASE_URL: 'http://project-ref.supabase.co' },
    { ...configuration, SUPABASE_URL: 'https://another.supabase.co' },
    { ...configuration, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_synthetic-forbidden' },
    { ...configuration, SUPABASE_PUBLISHABLE_KEY: '' },
    { SUPABASE_URL: configuration.SUPABASE_URL, SUPABASE_ANON_KEY: legacyKey('service_role') }]) {
    assert.throws(() => validateSupabaseAuth(invalid, databaseUrl));
  }
});
