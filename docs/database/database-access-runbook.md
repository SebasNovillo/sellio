# Database access hardening operational runbook

Date: 2026-11-25. **B.1 preparation only. No database or Dashboard execution is authorized by this document.**

**Current state, 2026-11-30:** B.2.3 was separately authorized and applied successfully. [Execution evidence](live-security-implementation.md) records the restricted NOLOGIN role, approved grants/revocations and 66 policies. Status: READY FOR RUNTIME CREDENTIAL PROVISIONING. Scripts 01/02 are one-time operations and must not be replayed against this applied state. Passwords, LOGIN, private-file changes, default CLI-loader activation and runtime cutover remain separately gated. This runbook itself grants no execution authority.

## B.2 approval gates

**B.2.4.3 completed, 2026-12-09:** credential separation, default CLI delegation and fail-closed startup identity/TLS checks are active. The admin URL is isolated in .env.migrations.local; .env.local contains runtime keys and the restricted-role URL entered privately by the owner. Actual NestJS/Prisma startup, identity/TLS/RLS/permissions/history-denial checks and HTTP 200 health passed. The default Prisma CLI and final admin integrity comparisons passed read-only. Status: DATABASE INFRASTRUCTURE COMPLETE. All verification pools/processes closed; normal `pnpm dev:api` or the built API's `pnpm start` uses the restricted identity. No migration, grant, membership, ownership or RLS change occurred.

**B.2.4.2B, 2026-12-07:** separately authorized LOGIN activation committed, and independent pre/post inspection confirmed LOGIN as the sole security change. The owner subsequently confirmed the private runtime verification passed with both identities sellio_runtime, client/upstream TLS 1.3, pass marker/exit code 0 and terminal closure. Independent completion checks again matched exact security/schema/history, logging and 22 empty-table counts through both strict-TLS admin endpoints. Status: READY FOR RUNTIME CUTOVER. All verification clients closed. Password disclosure, private environment changes, loader activation and runtime cutover remain excluded; obtain separate approval for cutover.

**B.2.4.2A, 2026-12-01:** fresh hosted preflight passed; the owner separately approved and the assistant verified secret-free READ ONLY transaction-local logging guards and automatic rollback restoration. Follow the [exact owner-private password procedure](runtime-password-provisioning.md#exact-owner-private-windows-procedure), including guards before hidden password entry. Status: MANUAL PASSWORD PROVISIONING REQUIRED. Assignment/post-verification are pending; no LOGIN, runtime authentication, credential-file change or CLI-loader activation is included.

**B.2.4.2A closure, 2026-12-02:** the owner confirmed private password assignment/commit, NOLOGIN, restored settings and session closure. Independent [post-provisioning verification](runtime-password-provisioning.md#post-provisioning-verification-completed) passed against both existing admin endpoints: strict client/upstream TLS, unchanged exact security/schema/history, all 22 tables empty and original logging values restored. Current status: READY FOR LOGIN ACTIVATION. Do not repeat password assignment. LOGIN, runtime authentication, loader/secret separation and runtime cutover remain separately gated; no runtime credential has been requested or used by the assistant.

Part B.2.2's [manual verification closure](live-security-review.md#manual-verification-closure), dated 2026-11-30, is READY FOR LIVE SECURITY IMPLEMENTATION. The owner confirmed the project/settings, saved Data API disablement and confirmed no external consumers; repository dependency review and post-change Prisma/TLS/schema checks passed. The unauthenticated HTTP 401 probe is inconclusive, so Dashboard deactivation remains owner-attested. Obtain explicit B.2.3 execution approval; neither local tests nor live read-only review authorize mutation. Existing snapshots are evidence, not a substitute for fresh implementation preflight/capture.

Obtain separate owner approval identifying sellio-dev, the exact reviewed SQL revision and isolated-test evidence, maintenance window, secret-isolation method and runtime cutover. No automatic isolated reprovisioning is required. The owner already disabled Data API; any further Dashboard change needs separate approval. Deferred TEMPORARY/global EXECUTE/ownership/staff/retention changes must not be added to this operation.

The files under [prisma/security](../../apps/api/prisma/security/README.md) are not Prisma migrations and have no automatic runner. Do not use migrate dev/reset, db push, generate a replacement initial migration or replay the applied initial migration to apply security changes. Capture an operational change record without falsifying Prisma migration history.

## Fresh target and snapshot preflight

1. Verify clean/reviewed repository state and the unchanged initial migration/schema. Confirm only the expected migration history exists and compare its checksum with the manifest. Detect live schema drift before applying grants.
2. Independently verify project identity from the approved private connection configuration/Dashboard. The SQL's postgres database/role names and history checksum are useful abort gates, not a unique dev-project identifier; production could have the same names and baseline.
3. Verify the official CA provenance, strict hostname/certificate settings, runtime transaction port and owner session port, and TLS on both observed hops within one read-only transaction. Do not print URLs, passwords or raw driver errors.
4. Inventory unrelated public objects, memberships, global defaults, ownership and policies. Review callable functions, especially SECURITY DEFINER execution grants and safe search_path settings, for indirect access that table ACLs/RLS cannot prevent. Do not change global EXECUTE defaults or managed functions in this operation. Stop on changes from the reviewed state; never widen the object allowlist automatically.
5. With an approved read-only client, capture all outputs of `00-capture-state.sql` into an owner-only environment-specific snapshot outside Git (for example the ignored API .security-snapshots directory). Include table/column ACL grantors/options, owners, defaults, policy expressions, role flags/memberships, schema/database ACLs and migration checksum. Do not capture role passwords, secret values, migration logs or business rows. Prisma db execute does not return SELECT result sets and is not a snapshot-capture tool.
6. Review and sign off the snapshot before any mutation. A missing/unreviewed snapshot is a blocker. Preserve preflight and post-apply snapshots separately; raw preflight permissions are evidence, not an automatically safe rollback target.

## Manual Dashboard dependency checklist

Record non-secret evidence for the intended project:

- Is Enable Data API on? Which consumers actually use generated REST/GraphQL/RPC endpoints?
- What schemas are exposed? Is public exposed? Do not infer this from a 401 response without an API key or from absent SQL settings.
- Is Automatically expose new tables/objects enabled? Inspect actual grants; toggling this is not a substitute for reviewing existing privileges.
- Are frontend/backend integrations using only Supabase Auth methods for sign-in/session management, or do they also query business data through .from()/RPC/GraphQL? Search current source and verify planned flows before changing the setting.
- Confirm planned Auth token issuance/JWKS validation remains separate from direct commerce-table access. Do not disable Auth or modify auth schema grants to disable the Data API.
- Confirm planned Storage calls use the Storage API with separately reviewed bucket/storage.objects policies or authorized server operations. They do not justify commerce-table CRUD grants. Do not modify storage schema grants/policies here.
- Verify admin/frontends use NestJS for business operations. If any existing consumer requires Data API business access, stop for an explicit architecture/dependency decision rather than restoring blanket grants.

The owner confirmed Data API is now disabled and no external client depends on its business-data endpoints. Do not toggle it again during B.2.3. If a future feature needs a data endpoint, approve a restricted exposed surface separately; do not move the existing 22 tables or add a speculative API schema in this task. Reopen dependency review for new consumers or changed settings. Validate Auth/Storage behavior when those integrations exist; current repository placeholders are not implemented dependencies.

## Isolated PostgreSQL test plan: provision only after approval

### Part B.2.1 opt-in local runner

The owner authorized disposable local testing on 2026-11-29, without authorizing any Supabase connection or change. The repository runner uses an independently initialized native PostgreSQL 17 cluster when Docker is unavailable. It never targets an existing installation's data directory or reads runtime/migration environment files. No system software is installed.

From the repository root, with PostgreSQL 17 binaries already installed:

```powershell
pnpm --filter @sellio/api test:security:isolated --run-isolated-security '--postgres-bin=C:\Program Files\PostgreSQL\17\bin'
```

The command generates Prisma Client offline, compiles tests and requires an explicit opt-in plus binary directory. It allocates a free loopback port, initializes a fresh UTF8/SCRAM cluster under the ignored API .security-snapshots directory and uses independent random owner/runtime passwords. A collision fails startup; it never attaches to another server. Queries verify the generated cluster marker, database, role, loopback address and port; owner connections also verify the exact data directory. Migration deployment uses Prisma 7.10.1 with a generated isolated config and an allowlisted child environment. It never invokes the real Prisma config or real credential cutover.

Local test transport is unencrypted loopback on this disposable cluster, not a verification of hosted TLS or pooler behavior. No Supabase URL or TLS setting is edited. The test machine's OS identity can read the private test directory; local file separation is not protection against that identity.

The runner captures baseline/secured metadata privately, simulates residual API grants and creator defaults, runs all four prepared security scripts and tests actual ACL/RLS behavior using valid synthetic fixtures and authenticated role connections. It covers every application column, expected permission SQLSTATEs, native Prisma operations, future defaults, transactional failure and secure ACL recovery. It emits a sanitized JSON result; raw errors, SQL passwords and child-process connection output are suppressed.

On normal success or test failure, clients close, pg_ctl stops only the explicitly owned data directory, and removal requires the matching owner marker and resolved workspace path. Test credentials, configs, snapshots and data are deleted together. On cleanup failure, stop and inspect only the reported owned test directory; verify its marker/data directory and stopped server before removal. Never stop a PostgreSQL service, remove a shared installation directory or clean unrelated clusters. An interrupted host/process can require this manual recovery.

The existing offline suite remains separate and never starts this runner. Re-running integration tests creates a fresh cluster. No successful local result authorizes Part B.2.2 live preflight, security changes, Data API settings or credential cutover.

Use a disposable, independently identified PostgreSQL 17 instance/database with no shared production/dev storage or credentials. The guarded SQL expects a database named postgres; use an isolated instance with that database name rather than weakening target guards or pointing tests at sellio-dev.

The approved test bootstrap must create only local stand-in API roles needed by the scripts: anon, authenticated, service_role (including its intentional bypass flag), and authenticator. These stand-ins do not reproduce every managed Supabase behavior. Apply the unchanged initial migration through pinned Prisma deploy, capture state, then run the prepared role/access SQL. No fixtures are inserted into sellio-dev.

| Test area | Required evidence |
| --- | --- |
| Role | NOLOGIN before activation; no ownership/memberships; no superuser, create-role/database, replication or bypass flags |
| Scope | Add an unrelated public test object and prove its existing ACL/owner/policies remain unchanged |
| Positive operations | SELECT/INSERT on 22, allowed column updates on 17 and leaf/configuration deletion on five |
| Immutable columns | Deny all other updates, including IDs, User.role/auth_id, order totals/snapshots, stable checkout inputs, payment amounts and event receipt identity |
| Append-only history | Deny UPDATE/DELETE on inventory_movement, order_item and order_address |
| User insertion | CUSTOMER/default succeeds through actual Prisma; MANAGER/ADMIN insertion fails; role updates fail |
| RLS | 66 exact policies; API identities remain denied; accidental SELECT grant in an isolated regression case remains row-denied for non-bypass roles |
| Bypass role | service_role still lacks all commerce ACLs; do not expect RLS to constrain its bypass attribute |
| API residuals | No table/column privilege, including TRUNCATE/REFERENCES/TRIGGER/MAINTAIN, on the explicit 23 targets |
| History | Runtime cannot read, insert, update, delete or truncate _prisma_migrations |
| DDL/escalation | Deny permanent CREATE/ALTER/DROP, ownership changes and SET ROLE to privileged/API roles; assess inherited TEMPORARY as deferred |
| Prisma | Real create/update/upsert, nested writes, RETURNING and transaction behavior, including updated_at writes and duplicate handling |
| Locks | Lock mutable aggregate roots; do not add UPDATE to immutable rows merely to satisfy row-lock requirements |
| Defaults | Future postgres-created test tables/sequences receive no runtime/API grants; unrelated creators/objects are unchanged |
| Future functions | Test explicit per-function execution revocation in the creation transaction; no global default change |
| Abort/recovery | Existing unsafe role, unexpected policy/owner/global grants and partial-stage failure stop safely; 02 rolls back atomically |

Actual shared-pooler authentication, managed-service compatibility and upstream certificate policy cannot be certified by the disposable local instance. They require separately authorized B.2 checks against the configured project. No permission test is performed by running DML with the current privileged postgres identity and assuming it represents runtime access.

## Approved B.2 sequence after isolated tests pass

For the next credential phase, use the [Part B.2.4.1 provisioning plan](runtime-credential-provisioning-plan.md). Its proposed gates refine the remaining password, LOGIN, migration-secret isolation and runtime cutover work below. The owner privately provisions a SCRAM password while the role remains NOLOGIN; LOGIN and cutover require subsequent explicit approval. No live operation is performed during preparation. The numbered role/access implementation steps below are historical for sellio-dev and must not be replayed.

For sellio-dev, role creation, access SQL and exact postconditions (steps 1–4) are now complete; the subsequent credential/cutover steps have not been authorized by B.2.3. Start a newly approved credential task with fresh read-only verification/snapshots, not a replay of 01 or 02. Preserve the automatic postgres-to-runtime ADMIN relationship with INHERIT=false/SET=false; the runtime has no outgoing memberships. Do not add memberships to make authentication work.

The manual checks in the review record are closed by the owner's confirmation and focused technical verification; explicit B.2.3 approval and fresh preflight remain mandatory. postgres is a hosted non-superuser owner/CREATEROLE identity, unlike the local bootstrap superuser; actual role creation and custom-role pooler authentication remain staged verification requirements. Script timeouts are per lock/statement, not an overall transaction deadline. Review strong relation locks, a maintenance window and a bounded operator/client deadline before executing; do not broaden permissions or alter managed roles after an unexpected failure. Metadata also confirms managed admin/read-all access will remain outside the runtime boundary.

1. Repeat fresh target/TLS/access preflight and snapshot capture; confirm exact owner-approved file checksums.
2. Execute only reviewed `01-create-runtime-role.sql` through the controlled owner connection. It creates NOLOGIN without password or memberships. PostgreSQL may record the creator's administrative relationship to the new role; this does not authorize a membership from runtime to postgres.
3. Execute `02-apply-runtime-access.sql` in its existing transaction. It preserves owners, revokes only the explicitly named existing objects, installs creator/schema-scoped future defaults and enables 66 policies. If any statement fails, stop. Do not drop existing policies, add CASCADE, broaden grants or automatically retry edited SQL.
4. Capture post-apply state and execute `03-verify-runtime-access.sql` read-only. Check exact column permissions, policies/predicates, ownership, memberships, default privileges and denied history/API access. Its allowed login state must be checked against the current deployment stage.
5. Provision a strong independent runtime password through the approved secret system. No password belongs in SQL source, logs, command arguments, history or this runbook. Do not rotate postgres automatically.
6. Prepare the separate ignored CLI environment from `.env.migrations.example`; move DIRECT_URL only after approval. Keep runtime .env.local with DATABASE_URL and runtime integration keys only. Remove migration keys from every runtime-loaded file, parent environment and deploy-secret set.
7. Activate the isolated CLI entry point only after that file/secret binding exists. The prepared command path is `--config prisma.migrations.config.ts`; after the successful cutover replace the legacy prisma.config.ts loader with the isolated implementation or an explicit re-export so no default CLI path keeps reading runtime files. Do not fall back to DATABASE_URL or silently keep a mixed-file fallback. Validate/generate/build continue to use the offline config.
8. Enable the login only after grants/policies/password and deployment isolation are approved and verified. Confirm custom-role session/transaction authentication before the API cutover. DATABASE_URL uses the custom runtime username with the same project suffix/transaction endpoint; DIRECT_URL retains the controlled owner/session identity. Preserve working CA settings exactly; pg uses sslrootcert/verify-full and the CLI engine uses sslcert/require/strict.
9. Switch runtime credentials, recycle API pools/processes and perform bounded allowed/denied checks using actual new credentials. Verify current_user/role flags, representative model access, TLS and upstream state within the same transaction. Run migration status through the isolated owner CLI and verify checksum/history unchanged. Do not insert business/seed data as a connectivity check.
10. Re-capture ACL/policy state, verify no new object ownership or API access, and record the cutover outcome. A NOLOGIN role, unverified pooler password, lingering migration secret in the runtime deployment or failed policy/Prisma test blocks cutover.

## Owner-private runtime authentication

Completed successfully by the owner during B.2.4.2B. The commands below are retained as the operation reference; do not repeat authentication without a new verification need. See the [completion record](runtime-password-provisioning.md#part-b242b-login-activated-owner-authentication-completed) for the distinction between owner-attested runtime results and independent admin checks.

Run in a private external Windows Terminal/PowerShell session with recording/transcription disabled, not in Codex's captured terminal. Replace only host/project placeholders with the same approved development endpoint values. Enter the existing runtime password from KeePassXC only at psql's hidden prompt; do not assign it to a variable, URI, file or PGPASSWORD. Do not use postgres credentials for this test.

```powershell
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = Join-Path $env:USERPROFILE '.postgresql\sellio-supabase-ca.crt'
$env:PGCONNECT_TIMEOUT = '10'
$env:PGAPPNAME = 'sellio-owner-runtime-auth'
$env:PSQL_HISTORY = 'NUL'
Remove-Item Env:PGPASSWORD, Env:PGSERVICE, Env:PGSERVICEFILE, Env:PGOPTIONS -ErrorAction SilentlyContinue
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X --password `
  --host '<POOLER_HOST>' --port 6543 --dbname postgres `
  --username 'sellio_runtime.<PROJECT_REF>' `
  --set=HISTFILE=NUL --set=ECHO=none --set=ECHO_HIDDEN=off `
  --set=VERBOSITY=sqlstate --set=SHOW_CONTEXT=never `
  --set=ON_ERROR_STOP=on --set=ON_ERROR_ROLLBACK=off `
  --file 'C:\Users\sebas\OneDrive\Escritorio\sellio\apps\api\.security-snapshots\runtime-activation-20261207\runtime-auth-readonly.sql'
"Verification exit code: $LASTEXITCODE"
```

Strict libpq verify-full enforces CA and hostname verification; \conninfo displays client TLS. Require current_user/session_user sellio_runtime, expected database/public schema/PostgreSQL/UTF8, upstream ssl=true/TLS 1.3, the final SELLIO_RUNTIME_AUTH_PASS marker and exit code 0. The script closes its read-only transactions and psql exits automatically. It checks denied history access inside an exception block, so the expected 42501 is reported as a successful denial rather than an uncaught error. No secret output is needed.

After entering the password, if no result arrives within 60 seconds, cancel with Ctrl+C and close the temporary terminal. On any failure stop, do not loop retries, and report only stage/SQLSTATE/exit code. LOGIN recovery is authorized when appropriate; NOLOGIN blocks new PostgreSQL authentication but does not close established clients or guarantee immediate pooler invalidation. Do not change credentials, grants or TLS settings to force a pass.

On success reply only: **SELLIO_RUNTIME_AUTH_PASS; exit code 0; client TLS 1.3; both identities sellio_runtime; upstream TLS 1.3; terminal closed.** Do not paste a transcript, password or connection URL. Authentication is owner-performed; after confirmation repeat admin read-only integrity checks before declaring READY FOR RUNTIME CUTOVER. No application credentials change in this phase.

## Runtime deployment isolation

Nest allowlists runtime configuration and rejects migration keys in either runtime env file or inherited DIRECT_URL/DATABASE_MIGRATION_URL/PGPASSWORD. ConfigService's process-env fallback is disabled, and files do not populate process.env. DATABASE_URL must contain the restricted username, postgres database, transaction port 6543 and explicit verified CA settings; URL overrides/owner credentials fail closed. The original mixed-file compatibility path is removed.

The default prisma.config.ts delegates to the isolated CLI config, reading only shell > .env.migrations.local > .env.migrations. It requires the postgres/session/strict-TLS URL and never falls back to runtime credentials. Offline build/test commands use prisma.offline.config.ts and need neither secret file. A successful health response is still per-request liveness, but Nest cannot initially listen until a bounded READ ONLY transaction verifies database/schema, both runtime identities, approved role flags, absence of membership/ownership/persistent DDL and upstream TLS. Startup failure closes pools and logs static errors without restoring owner credentials.

In production, use separate migration/runtime jobs and identities. The API artifact should contain compiled runtime code and production dependencies only; exclude Prisma CLI/config/security tooling, migration secret files and privileged secret-store access. Supply the public CA through a read-only trust-file mount. `.dockerignore` is a build-context safeguard, not proof of deployment isolation. Scan the actual image/artifact and inspect runtime secret bindings before approval.

Separate local files do not isolate two processes running as the same OS account. Migration credentials are not loaded/inherited by the API configuration, but the local account can still read its own migration file. Production requires separate deployment identities/jobs, artifacts and secret-store/filesystem access boundaries. No filesystem ACL, hosting identity, container or system-wide security setting is created by this task. Turbo excludes migration env files from build hashes; this does not replace operating-system/deployment isolation.

## Rollback and recovery

- Before changes, capture exact environment-specific ACLs, grantors/options, column ACLs, default privileges, policy definitions and ownership. Capture a known-good **secure** state after successful hardening. Do not commit snapshots or capture credentials/password hashes.
- If 01 succeeds and 02 fails, leave the runtime NOLOGIN and stop. The transaction protects 02's changes; investigate with read-only inspection. Do not automatically delete the role or alter migration history.
- On cutover failure, stop runtime traffic and drain/close only the affected runtime clients under the approved operational plan. Do not restart NestJS with postgres credentials.
- Restore or forward-fix only a reviewed secure allowlist/policy revision, using the captured state to identify exact differences. A first cutover has no previous least-privilege deployment: remain stopped until a reviewed fix passes, rather than restoring the insecure baseline.
- Never replay preflight ACLs blindly: they include unnecessary API-facing privileges. Keep those revoked, keep history inaccessible and preserve approved RLS. Do not weaken certificate/hostname validation or remove CA verification to restore availability.
- Restore runtime application/configuration versions only with the dedicated runtime secret and the isolated CLI path. Verify both allowed and denied operations again, then re-capture state. Any emergency exception requires new owner approval.
- Ownership remains postgres, so owner access remains the controlled recovery path. Never use reset, DROP OWNED, REASSIGN OWNED, destructive recovery, broad GRANT ALL or an automatic rollback SQL template.

## Future changes and deferred limitations

Every future application table must explicitly add its approved grants and command policies in the same reviewed security/migration change. Do not automatically apply this manifest to all public objects or grant runtime access to future Prisma bookkeeping. Defaults follow the actual creator; a future migration-owner change needs a new plan. Future application functions must revoke PUBLIC/API execution in their creation transaction; a schema-only default revoke cannot remove global PUBLIC EXECUTE.

PUBLIC TEMPORARY and global function defaults remain unchanged. Runtime has no permanent application DDL; inherited temporary-table creation remains a documented exception. Staff role provisioning, expiry extensions, historical purge/correction, Auth/Storage policies, production backups/rotation/auditing and ownership redesign remain separate work. No Part B.1 artifact authorizes any of those changes.
