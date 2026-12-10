# ADR-007: Supabase Auth for Identity

- **Status:** Accepted and implemented for backend Phase 7.1 under explicit owner instruction
- **Date:** 2026-11-17
- **Project:** Sellio V1
- **Related:** [System architecture](../architecture/Sellio_SYSTEM_ARCHITECTURE.md), [PRD](../architecture/Sellio_PRD.md)

## Context

Sellio is a reusable, initially single-store e-commerce platform with a customer storefront, administrative dashboard, and commerce backend. The project prioritizes a reliable test-mode purchase flow, maintainability, and future reuse without premature complexity.

## Decision

Use Supabase Auth for identity and sessions; the API verifies tokens and authorizes actions using server-managed roles in application data.

Phase 7.1 uses AuthModule/UsersModule, global deny-by-default guards, safe `/api/auth/me` and `/api/users/me` endpoints, and explicit first/last-name updates. Existing User.authId is the unique identity mapping; find/create/unique-conflict recovery provisions only CUSTOMER without updating protected IDs. Roles are resolved from PostgreSQL on each request. No schema, grant or policy change is needed.

The active development signing key is owner-confirmed ECC P-256/ES256, also advertised by its public JWKS. JOSE 6.3.1 verifies ES256/RS256 signatures and issuer/audience/time/session claims against the fixed project key set; Supabase's Auth endpoint verifies legacy HS256. Every request also checks the current Auth user using a public publishable/anon key, so provider failure rejects access rather than falling back. No JWT secret or service-role key is loaded for verification. Public Auth configuration is validated against the configured database project. [Supabase JWT verification](https://supabase.com/docs/guides/auth/jwts#verifying-a-jwt-from-supabase)

## Alternatives considered

Custom JWT/password system; Auth.js; another managed identity provider.

## Consequences and trade-offs

Passwords/sessions stay with Supabase. Every protected request depends on the Auth server in addition to cached public signing keys; outages return 503 without profile provisioning. The existing schema has no local status/deletion field; provider user restrictions are checked without inventing one. Email-backed profiles are required by the current model. First-time email copying, future email synchronization, controlled staff bootstrap, rate limiting and production session policy are documented in the [implemented API guide](../../README.md#backend-authentication-and-profiles). No instantaneous sign-out/revocation guarantee or complete production readiness is claimed.

## Validation and revisit trigger

Generated-key token and isolated HTTP tests cover signature/scope/time validation, rotation, provisioning races, RBAC, owner-only profile updates and privilege escalation. Existing DB security regression checks and actual hosted read-only startup/health/Swagger/401 verification pass. Real hosted Auth-user/profile creation remains separately authorized work; its signed-in end-to-end flow is not claimed verified.

## Notes

This implementation preserves the accepted database access boundary in ADR-011. The remaining production/session/bootstrap work does not authorize a schema/security change or automatic administrator creation.
