import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, decodeJwt, decodeProtectedHeader, errors, jwtVerify, type JWTPayload } from 'jose';
import type { VerifiedIdentity } from './authenticated-user.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const email = (value: unknown): value is string => typeof value === 'string'
  && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

@Injectable()
export class AuthService {
  private readonly issuer: string;
  private readonly publicKey: string;
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(config: ConfigService) {
    this.issuer = config.getOrThrow<string>('SUPABASE_URL') + '/auth/v1';
    this.publicKey = config.get<string>('SUPABASE_PUBLISHABLE_KEY') || config.getOrThrow<string>('SUPABASE_ANON_KEY');
    this.keys = createRemoteJWKSet(new URL(this.issuer + '/.well-known/jwks.json'), {
      timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000,
    });
  }

  private validateClaims(claims: JWTPayload): string {
    const now = Math.floor(Date.now() / 1000);
    const audience = claims.aud === 'authenticated'
      || (Array.isArray(claims.aud) && claims.aud.length === 1 && claims.aud[0] === 'authenticated');
    if (claims.iss !== this.issuer || !audience || claims.role !== 'authenticated'
      || typeof claims.sub !== 'string' || !uuid.test(claims.sub)
      || typeof claims.session_id !== 'string' || !uuid.test(claims.session_id)
      || !Number.isInteger(claims.exp) || !Number.isInteger(claims.iat)
      || (claims.exp as number) <= now || (claims.iat as number) > now + 5
      || (claims.iat as number) < 0 || (claims.exp as number) <= (claims.iat as number)
      || (claims.nbf !== undefined && (!Number.isInteger(claims.nbf) || claims.nbf > now))
      || claims.is_anonymous === true) throw new UnauthorizedException();
    return claims.sub.toLowerCase();
  }

  async verifyAccessToken(token: string): Promise<VerifiedIdentity> {
    let claims: JWTPayload;
    let algorithm: string | undefined;
    try {
      if (token.length > 8192) throw new Error();
      algorithm = decodeProtectedHeader(token).alg;
      // These values are untrusted until signature verification or the Auth server succeeds.
      claims = decodeJwt(token);
      this.validateClaims(claims);
    } catch { throw new UnauthorizedException(); }

    if (algorithm === 'ES256' || algorithm === 'RS256') {
      try {
        const verified = await jwtVerify(token, this.keys, {
          issuer: this.issuer, audience: 'authenticated', algorithms: ['ES256', 'RS256'],
          requiredClaims: ['sub', 'exp', 'iat', 'role', 'session_id'],
        });
        claims = verified.payload;
      } catch (error) {
        if (error instanceof errors.JWKSTimeout || error instanceof TypeError
          || (error instanceof errors.JOSEError && error.code === 'ERR_JOSE_GENERIC')) {
          throw new ServiceUnavailableException('Authentication verification is temporarily unavailable.');
        }
        throw new UnauthorizedException();
      }
    } else if (algorithm !== 'HS256') {
      throw new UnauthorizedException();
    }

    const authId = this.validateClaims(claims);
    let response: Response;
    try {
      // Auth verifies HS256 without exposing its shared secret, and checks the current user for all modes.
      response = await fetch(this.issuer + '/user', {
        headers: { Authorization: `Bearer ${token}`, apikey: this.publicKey },
        signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store',
      });
    } catch { throw new ServiceUnavailableException('Authentication verification is temporarily unavailable.'); }
    if (response.status === 429 || response.status >= 500) {
      throw new ServiceUnavailableException('Authentication verification is temporarily unavailable.');
    }
    if (!response.ok) throw new UnauthorizedException();
    let user: Record<string, unknown>;
    try { user = await response.json() as Record<string, unknown>; }
    catch { throw new UnauthorizedException(); }
    if (!user || typeof user.id !== 'string' || user.id.toLowerCase() !== authId
      || !email(user.email) || user.is_anonymous === true || user.deleted_at
      || (user.banned_until && (typeof user.banned_until !== 'string'
        || !Number.isFinite(Date.parse(user.banned_until)) || Date.parse(user.banned_until) > Date.now()))) {
      throw new UnauthorizedException();
    }
    return { authId, email: user.email };
  }
}
