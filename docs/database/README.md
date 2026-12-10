# Database

The approved architecture includes **22 entities**, with CheckoutAttempt separate from Payment. The unchanged initial migration, including all 13 enums and custom PostgreSQL constraints, was applied and verified in sellio-dev on 2026-11-23. Application tables are empty; future database changes require separate approval.

- [Database design](Sellio_DATABASE_DESIGN.md)
- [Implementation specification and Prisma plan](DATABASE_IMPLEMENTATION_SPEC.md)
- [Canonical ERD](ERD.md)
- [Initial migration application, verified inventory and remaining security work](initial-migration-verification.md)
- [Part A foundation, environment, offline checks and custom migration SQL](PRISMA_FOUNDATION.md)
- [Accepted CheckoutAttempt entity decision](../decisions/ADR-010-checkout-attempt.md)
- [Database access hardening decisions and implementation status](database-access-security.md)
- [Security deployment, isolated testing and rollback runbook](database-access-runbook.md)
- [Part B.2.1 isolated PostgreSQL security verification](isolated-security-verification.md)
- [Part B.2.2 hosted review and completed manual verification](live-security-review.md)
- [Part B.2.3 applied live security controls and credential approval gate](live-security-implementation.md)
- [Part B.2.4.1 runtime credential provisioning preparation and staged approval gates](runtime-credential-provisioning-plan.md)
- [Part B.2.4.2A hosted password preflight and owner-private provisioning instructions](runtime-password-provisioning.md)
- [Accepted runtime access design](../decisions/ADR-011-database-access.md)

PostgreSQL and Prisma 7.10.1 are the persistence stack. Schema validation, client generation, type checks and builds use the offline configuration and require no database. The API requires a restricted DATABASE_URL and performs bounded read-only identity/privilege/upstream-TLS verification before listening.

Part B.2.3 is READY FOR RUNTIME CREDENTIAL PROVISIONING: the restricted role, approved grants/revocations and 66 RLS policies are applied and verified. The role remains NOLOGIN; passwords, secret separation and runtime cutover require separate explicit approval. The existing API still uses postgres. Data API disablement/no external consumers remain owner-confirmed; the earlier HTTP 401 was inconclusive. Supabase Auth and Storage remain planned integrations through their own APIs.

Part B.2.4.1 documents the proposed private owner provisioning procedure, custom-role pooler configuration, exact future file changes and recovery plan. Preparation makes no live connection, creates no password and activates no loader or role. Use its staged gates for the next approved task; earlier pre-migration instructions are historical, not directions to replay the applied migration/security SQL.

Part B.2.4.2A is READY FOR LOGIN ACTIVATION as of 2026-12-02. The owner confirmed private password assignment/commit and session closure; independent read-only post-checks verified restored logging, strict TLS, unchanged security/schema/history and 22 empty application tables. NOLOGIN, private env files, the default CLI loader and current API identity remain unchanged. LOGIN and runtime-role authentication require separate explicit approval.

Part B.2.4.2B, separately authorized on 2026-12-07, enabled LOGIN as the only role-attribute change. The owner confirmed successful private runtime authentication and verification; independent admin completion checks confirmed unchanged security/schema/history, restored settings, 22 empty tables and strict TLS. Status: READY FOR RUNTIME CUTOVER. See the [operation record](runtime-password-provisioning.md#part-b242b-login-activated-owner-authentication-completed). Private env files, the default CLI loader and NestJS credentials are unchanged; runtime cutover requires separate explicit approval.

**B.2.4.3, 2026-12-09: DATABASE INFRASTRUCTURE COMPLETE.** Runtime/migration separation and fail-closed startup checks are implemented. After owner-private entry, actual NestJS/Prisma startup, verified TLS, both runtime identities, active RLS/effective permissions, denied history access and HTTP 200 health passed. The activated default Prisma CLI passed read-only admin/TLS/history assertions. Final exact security/schema/history comparisons and 22 empty-table checks passed. No migration or database security change occurred. See the [implementation record](runtime-password-provisioning.md#part-b243-runtime-cutover-implementation).

`apps/api/.env.example` documents runtime DATABASE_URL; `.env.migrations.example` documents CLI-only DIRECT_URL. Runtime rejects migration credentials in its files/inherited environment. Both default and explicit migration configs use isolated files and reject runtime/absent credentials. See [Supabase connections](SUPABASE_CONNECTIONS.md) and the security runbook for the transaction/session pooler split and deployment boundaries. Seed data and business services remain deferred.
