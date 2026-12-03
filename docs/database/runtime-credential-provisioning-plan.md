# Part B.2.4.1: runtime credential provisioning preparation

Date: 2026-12-01 (America/Chicago). **Preparation only. No Supabase connection, SQL execution, credential generation/assignment, LOGIN activation or cutover is authorized by this record.**

## Repository assessment and evidence boundary

The working tree was clean before preparation. Commit `3b8125f` (`docs(database): record successful live security implementation`) contains the tracked [B.2.3 implementation record](live-security-implementation.md). The committed state records sellio_runtime as NOLOGIN, without an assigned password, with the approved 22-table matrix and 66 policies. These are historical hosted observations, not freshly rechecked live facts on this date. The next live phase must verify them again.

Prisma/client/PrismaPg remain pinned to 7.10.1. The API uses a lazy PrismaService; startup/health do not query PostgreSQL. Nest shutdown hooks call the service's disconnect hook. Runtime configuration allowlists application keys, does not populate process.env from files, ignores migration keys in legacy files, rejects inherited migration URLs, and disables ConfigService process-env fallback. The current DATABASE_URL still selects postgres.

The prepared prisma.migrations.config.ts reads only DIRECT_URL from shell > .env.migrations.local > .env.migrations. It does not read runtime files or fall back to DATABASE_URL. The default prisma.config.ts still uses its legacy dotenv loader and must not be activated/replaced during preparation. Current runtime parsing still reads bytes from the legacy mixed file; filtering keys is not filesystem secret isolation.

## Private password provisioning: proposed owner procedure

**B.2.4.2A closure, 2026-12-02:** the owner confirmed successful private password assignment with NOLOGIN preserved. The [independent post-provisioning checks](runtime-password-provisioning.md#post-provisioning-verification-completed) passed and logging values match the pre-password baseline. Assignment is owner-attested; no password/hash or runtime login was tested. Status: READY FOR LOGIN ACTIVATION, requiring separate explicit approval before LOGIN, runtime diagnostics or configuration cutover. The preparation/provisioning entries below retain their historical scope.

**B.2.4.2A execution update, 2026-12-01:** fresh hosted preflight passed. The [owner-private procedure](runtime-password-provisioning.md#exact-owner-private-windows-procedure) adds officially documented transaction-local logging/statistics guards before secret entry; their permissions/effective values and rollback restoration were tested read-only under separate owner approval. Use that guarded procedure for password assignment, which remains pending owner action. The original preparation-only scope below is historical; LOGIN and cutover remain separately gated.

Execute only after approval for password provisioning and its read-only preflight. LOGIN is a separate approval gate.

1. Use a trusted owner-controlled password manager with documented cryptographically secure generation. Generate a new independent secret locally, preferably **32 random bytes encoded as 64 hexadecimal characters (256 bits)**. This is a specification, not a generated credential. Keep it in the approved password manager/secret store; never ask the assistant to print it or paste it into chat, SQL Editor history, command arguments, source, fixtures or terminal output. Configure clipboard expiry/history and suppress session recording before entry.
2. Privately authenticate as the existing controlled postgres identity through the approved session endpoint. Use an up-to-date psql client with `-X` (no startup scripts) and an interactive owner-password prompt, not a password-bearing URI, PGPASSWORD assignment or shell-expanded secret argument. Use the existing official CA through libpq's **verify-full/sslrootcert** settings. The installed Prisma CLI's sslcert dialect is not psql's CA parameter.
3. With bounded read-only preflight, verify the known project, database/role, strict TLS, complete approved role flags/ACLs, NOLOGIN, non-expired rolvaliduntil, schema/history and empty application tables; capture fresh approved security metadata. Do not read pg_authid/pg_shadow or password verifiers. Role metadata may be read from pg_roles. Confirm owner authority and the approved secure recovery state before proceeding.
4. Check `SHOW password_encryption`. Require SCRAM-SHA-256. If needed, obtain approval for a **session-only** password_encryption setting to scram-sha-256; do not change cluster configuration, downgrade to MD5 or alter pg_hba/provider authentication machinery. A mismatch or unsupported client stops provisioning.
5. The owner runs the psql meta-command below and supplies the new raw secret only to its hidden prompts. The target is the bare database role, not the pooler routing username:

   ```text
   \password sellio_runtime
   ```

   PostgreSQL documents that this command encrypts the new password before sending ALTER ROLE, keeping cleartext out of command history/server statements. [psql 17 reference](https://www.postgresql.org/docs/17/app-psql.html#APP-PSQL-META-COMMAND-PASSWORD)
6. Treat the transmitted SCRAM verifier as sensitive too. Before assignment, confirm client echo/debug/transcript capture is off and the chosen hosted logging/auditing path redacts or excludes credential material. Never promise universal third-party log redaction based on the client alone. If safe handling cannot be established, stop for manual review; do not change provider logging settings or use inline password SQL as a workaround. Record only operation success and role metadata, never a password/hash or raw error payload.
7. Verify NOLOGIN and all other flags/memberships/ACLs remain unchanged. Password provisioning must not include LOGIN, expiry-policy changes, role grants or ownership changes. Close the owner connection and clear temporary clipboard material. Keep the API and default CLI on their current configuration until the next approved stages.

SCRAM is the preferred supported password method; it is selected when setting the password, not by URL encoding. Its hosted availability/current configuration will be checked live later. [PostgreSQL password authentication](https://www.postgresql.org/docs/17/auth-password.html)

## Expected shared-pooler configuration

Supabase documents custom-role shared-pooler usernames as ROLE.PROJECT-REF for both modes. Copy the actual project host from Dashboard Connect; do not derive it from a region. Keep database postgres and the existing official CA. [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres#endpoints-and-ip-versions)

All strings below are **placeholders**, not usable credentials:

```text
# NestJS runtime, transaction mode
DATABASE_URL=postgresql://sellio_runtime.<PROJECT_REF>:<ENCODED_RUNTIME_PASSWORD>@<POOLER_HOST>:6543/postgres?sslmode=verify-full&sslrootcert=<ENCODED_CA_PATH>

# Optional separate pg/psql runtime-role session diagnostic; never overwrite DIRECT_URL
postgresql://sellio_runtime.<PROJECT_REF>:<ENCODED_RUNTIME_PASSWORD>@<POOLER_HOST>:5432/postgres?sslmode=verify-full&sslrootcert=<ENCODED_CA_PATH>

# Prisma migration CLI only, controlled administrative identity
DIRECT_URL=postgresql://postgres.<PROJECT_REF>:<ENCODED_ADMIN_PASSWORD>@<POOLER_HOST>:5432/postgres?sslmode=require&sslaccept=strict&sslcert=<ENCODED_CA_PATH>
```

Percent-encode reserved password characters once as a URI component; preserve the raw password in its manager and hidden password prompts. Do not encode/double-encode the whole URI. Encode the CA path separately. API keys are not database passwords. The diagnostic role uses its own password; never reuse the postgres password. The CLI TLS names are the existing project-verified Prisma-engine settings; pg/psql use sslrootcert instead. Generic sslmode=require alone is not a substitute for these verified driver-specific settings.

The pinned PrismaPg implementation sends unnamed statements with statementNameGenerator unset; an offline test checks this. Preserve that configuration on the transaction pooler. Session state cannot be assumed across transactions; identity and pg_stat_ssl must be sampled inside the same transaction. Keep the singleton/client-side pool and review total connections before scaling. No adapter upgrade or new dependency is needed. Generic Prisma connection_limit/pgbouncer examples are not the mechanism controlling this installed node-postgres adapter.

Documented Supavisor limitations include short credential-cache delays after password changes and expired VALID UNTIL values causing auth-query secret errors. Use bounded reconnects/backoff, not repeated rotations or tight retry loops; stop on persistent errors/circuit-breaker responses. [Rotation troubleshooting](https://supabase.com/kb/troubleshooting/supavisor-error-password-authentication-failed-after-password-rotation), [expired-role troubleshooting](https://supabase.com/kb/troubleshooting/supavisor-connection-error-fatal-eauthquery-unsupported-or-invalid-secret-format-d23dd4). Do not create a replacement role, extend expiry, add memberships or modify hosted auth_query functions to force a test through. A direct-endpoint diagnostic requires separate approval and suitable networking; it is not an automatic fallback.

The format, password methods and failure modes are documented. This project's future role authentication, propagation timing, observed backend identity, negotiated TLS and upstream certificate policy are **not proven by preparation or the earlier postgres connection tests**. Data API disablement does not itself validate or replace PostgreSQL role authentication.

## Exact future cutover changes

These are proposed changes for a separately approved task, not changes made now:

| File/surface | Required future action |
| --- | --- |
| apps/api/.env.local | Set DATABASE_URL to the restricted transaction-role URL; retain runtime keys only; remove DIRECT_URL and legacy DATABASE_MIGRATION_URL after the migration-only secret is safely provisioned |
| apps/api/.env, if present | Remove migration credentials and stale runtime overrides; review precedence privately without printing values |
| apps/api/.env.migrations.local | Create/update privately from the existing .env.migrations.example only after approval, preserving any existing file; store DIRECT_URL with owner/session credentials and existing CLI CA settings |
| Owner shell/deployment bindings | Migration jobs receive only migration secrets; API launchers receive only runtime secrets and CA access. Remove inherited migration variables, stale owner DATABASE_URL values and privilege-bearing mounts from the API |
| apps/api/prisma.config.ts | Replace legacy dotenv loading with an explicit delegation to the prepared isolated migration config, after its private secret source exists |
| apps/api/test/database.test.ts and environment.test.ts | Verify default CLI delegation, missing DIRECT_URL failure for connected commands, no runtime-file fallback, runtime-only loading and sanitized failures using synthetic values/TCP guards |
| apps/api/src/config/environment.ts | Proposed cutover guard: reject an owner/other runtime username and missing/insecure runtime TLS options. This enforces the already approved role/TLS target; exact implementation and synthetic fixtures require review in the code-change phase |
| apps/api/src/main.ts / diagnostic error paths | Review startup/error sanitization; change only if necessary to prevent raw connection/driver errors reaching logs |
| README.md and affected connection/security docs | Replace compatibility instructions with the actually verified active paths and secret/role boundaries |

The intended default CLI delegation is a small future edit, supported by the existing noEmit/allowImportingTsExtensions Prisma TypeScript configuration:

```ts
export { default } from './prisma.migrations.config.ts';
```

No functional edit is currently required to prisma.migrations.config.ts, runtime-environment.ts, environment-files.ts, PrismaService, .gitignore or .dockerignore. Retain blank environment examples; revise their stage comments only when activation occurs. apps/api/package.json scripts build/typecheck/db:validate/db:generate/db:format/test:database remain on prisma.offline.config.ts. No automatic connected script, install hook, migration or startup query is proposed. Connected owner verification uses the isolated CLI path; no migration is applied as an authentication test.

turbo.json already omits DIRECT_URL from runtime task env; keep it absent. Review its .env* build inputs and the actual build/deployment secret bindings so migration files are absent from runtime jobs. .dockerignore excludes real env files from Docker contexts but is not proof of image/hosting isolation. Runtime artifacts should allowlist compiled API code/production dependencies and a read-only CA mount, excluding migration secrets/configs/tools. Verify both examples stay tracked and every real env file stays ignored. Frontends receive no PostgreSQL URL or administrative secret.

Separate local files under one OS account do not stop a compromised process reading both files. Production requires separate jobs/identities and secret-store/filesystem access boundaries. The current validator checks URL syntax, not role identity or strict TLS policy; actual current_user/session_user checks remain necessary even after a future startup guard. No new guard, loader or secret boundary is claimed active today.

## Stages, approval gates and stop conditions

Each gate needs explicit owner approval identifying project, operations, secret-handling method, timeouts and recovery scope. Approval for a stage does not imply the next one.

| Step | Proposed operation / acceptance gate |
| --- | --- |
| 1 — preflight | Approved bounded read-only identity/TLS/NOLOGIN/ACL/history/empty-table verification; fresh approved 00 capture. Stop on drift, unexpected activity or role flags |
| 2 — provision | Owner privately assigns only the new password using the procedure above. Confirm NOLOGIN, unchanged grants/policies/ownership and sanitized success; no password/hash capture |
| 3 — activation | Separate approval for LOGIN, restricted diagnostics and emergency NOLOGIN recovery. Keep the API stopped for cutover and its credentials unchanged until diagnostics pass |
| 4 — poolers | Open bounded, single-client custom-role connections on 6543 and, if approved, 5432 using the documented username; close every client. Stop on unexplained authentication/cache/expiry/tenant errors |
| 5 — TLS | Verify CA/hostname and socket authorization. In each single READ ONLY transaction, sample backend PID plus pg_stat_ssl; require upstream ssl=true. Encryption observations do not establish upstream certificate-validation policy |
| 6 — identity | Require current_user and session_user sellio_runtime, no superuser/bypass/create-role/database/replication attributes, no privileged membership or unexpected ownership. Do not SET ROLE to make a postgres-authenticated session pass |
| 7 — permissions | As owner run approved read-only verifier 03. As runtime, SELECT application tables and check effective table/column rights. In separate read-only transactions, expect 42501 for migration-history reads; ROLLBACK on expected errors. No hosted write test is covered by this plan |
| 8 — isolation | Provision migration-only secret source, activate CLI delegation and run synthetic loader tests. Bounded owner CLI read-only identity/history verification must still work; missing DIRECT_URL must fail safely without runtime fallback |
| 9 — cutover | Separate approval for private runtime-file/deployment changes and process restart. Admit only restricted runtime credentials; clear owner/migration values and mounts. Validate rendered artifact/secret bindings without printing secrets |
| 10 — startup | Build/restart NestJS with its normal shutdown/start hooks and port 4000. Health alone is insufficient; explicitly run a bounded readonly query through the actual PrismaService and verify restricted identity/TLS/role flags |
| 11 — final | Re-run exact metadata assertions, empty-table counts and unchanged initial migration/history; capture final secure metadata and sanitized outcome. Close diagnostic clients and drain old affected pools |
| 12 — acceptance | Stop and report before business traffic/new features. Any future hosted write test needs separate explicit approval and rollback-only synthetic fixtures checked for triggers/nontransactional effects; no persistent test data |

Expected future bounds: connect 10s, ordinary statements 5s, pg query deadline 12s, Prisma transaction wait/execution 10s and CLI subprocess 30s, with an overall operator deadline and limited retries. Read-only identity/TLS checks must share a transaction on port 6543. Use non-secret metadata and SQLSTATE/Prisma codes only; never serialize process.env, URLs, full driver errors or password verifiers. Keep approved historical-record/customer-insertion protections; do not grant more rights to satisfy an ORM failure.

## Recovery without privileged runtime fallback

- On TLS/identity/permission/configuration failure, stop cutover and gracefully stop affected NestJS processes/pools using existing shutdown hooks. Keep business traffic closed. Close all diagnostic connections; leave unrelated services alone.
- If LOGIN was enabled, use the separately approved owner recovery path to restore NOLOGIN. This prevents new authentication but does not terminate established client/upstream sessions. Drain/close the affected runtime pools; targeted backend termination or provider pooler intervention needs explicit approval. Do not reset a database or kill unrelated connections.
- If a secret may have leaked, deactivate login and rotate only the runtime password through the same private procedure under approval; invalidate old secret-store bindings and recycle affected clients. Do not rotate postgres, repeatedly guess passwords or dump verifiers to diagnose caching. Re-authentication after propagation needs a new controlled test.
- Restore only the last approved restricted-runtime configuration plus isolated migration job/configuration. Never put the old postgres DATABASE_URL back into the API or restore the mixed-file legacy CLI fallback as an availability shortcut. Before the first successful restricted deployment there is no safe previous runtime credential configuration: remain stopped while forward-fixing.
- Environment loading failures require fixing the named secret source/precedence without logging values. Migration-owner access remains separate for maintenance; if unavailable, stop for owner review rather than giving the runtime more privileges. Do not rerun scripts 01/02, recreate the role or alter existing grants/RLS/ownership.
- For persistent pooler problems, retain sanitized evidence and seek provider/owner review. Do not switch to an unapproved endpoint, lower TLS verification, re-enable the Data API or change managed roles/authentication functions.

## Preparation validation and readiness

Completed offline on 2026-12-01:

- Prisma schema validation and fresh Prisma Client generation (7.10.1) passed.
- All 20 existing database/environment/migration/security tests passed; the isolated database runner was not invoked.
- Workspace lint and TypeScript checks passed. Workspace builds passed using existing Turbo build cache; API TypeScript checks and the infrastructure tests regenerated the client locally.
- All 30 relative Markdown links in the five changed documents resolve. Git diff whitespace checks and the new-file whitespace check passed; credential-pattern inspection found only placeholder connection examples and no secret material.
- SHA-256 comparisons confirm all 59 protected application/configuration/security/migration and private-environment paths are unchanged, including absent private files remaining absent. No source, dependency, schema, applied migration or private configuration change was made.
- Real environment paths remain ignored, and both environment examples remain tracked. Existing Docker exclusions remain unchanged. No database connection, SQL execution, credential generation, LOGIN activation or cutover occurred.

The existing nested-pnpm useNodeVersion warning remains non-fatal; no toolchain upgrade is part of this task. Pattern inspection is not a universal secret detector. Offline validation cannot prove hosted authentication, provider logging redaction, live role state or deployment isolation. Those remain explicit future stage gates.

**READY FOR RUNTIME ROLE ACTIVATION** — preparation is complete. This means the procedure is ready for an explicitly approved staged task; the recorded sellio_runtime state remains NOLOGIN. Password provisioning, LOGIN, secret separation/code changes and runtime cutover require explicit approval as scoped above. No live operation is authorized by B.2.4.1. In particular, confirm safe owner-side secret entry/log handling and SCRAM support before assigning a password, and stop on any fresh preflight discrepancy.
