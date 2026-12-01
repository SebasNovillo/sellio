# Part B.2.2: hosted database security review

Date: 2026-11-30 (America/Chicago). **READY FOR LIVE SECURITY IMPLEMENTATION.** The owner closed the Dashboard/external-dependency verification gate, and post-change read-only checks passed. No schema or prepared-SQL incompatibility was found. This readiness result does not authorize security execution or credential cutover; Part B.2.3 still requires explicit approval.

**Subsequent B.2.3 execution:** the owner separately approved the role/access SQL, which is now applied and verified with the role NOLOGIN. Current state: READY FOR RUNTIME CREDENTIAL PROVISIONING; see the [implementation record](live-security-implementation.md). Findings below describe the historical pre-hardening review, including the then-existing API grants and disabled RLS. Credential provisioning/LOGIN/cutover remain unauthorised by that implementation phase.

## Manual verification closure

The following are **owner-confirmed Dashboard findings**, not settings independently observed by this review:

| Setting | Owner-confirmed result |
| --- | --- |
| Project | sellio-dev; reference matches the inspected environment; Healthy |
| SSL enforcement | Remains enabled |
| Previous Data API state | Enabled; exposed schemas public and graphql_public |
| Previous exposure | 0 of 23 tables; no exposed functions available |
| Automatic exposure | Disabled |
| Extra search path | public, extensions |
| Owner action | Disabled Data API, saved configuration and observed “Data API disabled” confirmation |
| Other settings | No other Dashboard settings intentionally modified |

The owner also explicitly confirmed that no clients, scripts, scheduled jobs or integrations outside this repository depend on the project's PostgREST/Data API or GraphQL database endpoints. External absence is owner-attested, not independently inventoried. There is no remaining known dependency blocker; new external consumers or changed settings require renewed review.

Repository inspection covered application/shared source, package manifests and lockfile, environment examples, Turbo configuration, GitHub Actions and integration/deployment configuration. No Supabase database SDK dependency, database .from()/.rpc() operation, /rest/v1/ request, GraphQL client/request or external Data API integration configuration was found. Matches were future Auth/Storage environment placeholders, Turbo environment allowlists, test simulations and documentation/ADRs. These are not live Data API consumers. Application code and dependencies were not modified. Future Auth/Storage integrations remain planned and require separate functional validation through their own APIs; they do not establish a present commerce-table PostgREST dependency.

**Independently verified after the owner's change:** the existing PrismaService completed a READ ONLY transaction through port 6543; Prisma CLI 7.10.1 completed its read-only identity/upstream-SSL assertion through port 5432. Dedicated pg diagnostics preserved strict CA/hostname verification and observed TLS 1.3 / TLS_AES_256_GCM_SHA384 on both client connections and sampled upstream backends. The actual Prisma runtime transaction also reported upstream ssl=true/TLS 1.3. Project routing matched the prior fingerprint; database/schema/role remained postgres/public/postgres, server 17.12/UTF8. Upstream certificate-validation policy remains unverified.

Ordered definitions, ownership and table ACL/RLS flags for public relations, all 205 application columns, 13 enums, PK/FK/CHECK constraints and indexes matched the prior reviewed snapshot exactly. The single completed initial migration and checksum were unchanged; all 22 application tables remained empty. There was no evidence of unexpected application schema/data changes from deactivation. The initial review's complete managed-role/function audit was not reissued as part of this focused closure.

A bounded unauthenticated GET to the project's PostgREST root returned **HTTP 401**, with no existing anon key available for that probe. It did not return an explicit disabled-service response. This is **inconclusive**, not independent proof of disablement and not proof that the Data API remains enabled. No new or privileged API credentials were requested or used. Saved deactivation is supported by the owner's Dashboard confirmation. GraphQL availability was not independently probed.

Post-change evidence was captured at **2026-11-30 22:10 CST / 2026-12-01T04:10:38.623Z** under ignored apps/api/.security-snapshots/manual-closure-20261130, file `post-change-evidence-2026-12-01T04-10-38-623Z.json`. Limits were 10-second connections/Prisma transaction waits and execution, 5-second ordinary statements, 12-second pg query deadlines, 30-second CLI execution and an 8-second HTTP probe. Connections and CLI processes closed after verification. Temporary query/config helpers were removed; retained JSON evidence contains no credentials or connection URLs and is not a rollback script. Local checks for this closure are recorded below. No live security SQL, migration, role, policy or credential change was made by the assistant.

Closure validation passed: offline Prisma schema validation/Client generation, all 20 existing offline tests, workspace lint/typecheck/build (Turbo cache for unchanged tasks), documentation links, Git diff checks and secret-pattern checks on changed documents and retained evidence. Hash comparisons confirmed private environment files, Prisma configs/schema/migration and approved security SQL/manifest unchanged. Only the four requested Markdown documents were updated, preserving the initial review's uncommitted documentation work. The existing pnpm useNodeVersion warning remains unrelated. No dependencies, application code, branches, commits or pushes were changed/created.

## Evidence and connection identity

The initial review began with a clean working tree; closure preserved its existing four documentation changes. The ignored development configuration was read without printing secrets or changing files. Both configured pooler usernames route to the same project reference, represented here only by SHA-256 prefix `51aa789eb19a9927`. Their host/database agree; ports are transaction 6543 and session 5432. SUPABASE_URL is unset, so no second configured project URL was available for comparison. The previously pending Dashboard-name/reference mapping is now owner-confirmed as recorded above.

Both endpoints authenticated as session/current role postgres, database postgres, schema public, PostgreSQL **17.12**, UTF8. Each sampled identity/backend/TLS query ran in one explicit READ ONLY transaction. Both pg client sockets were authorized, passed explicit hostname verification and negotiated **TLS 1.3 / TLS_AES_256_GCM_SHA384**. The official CA's self-signature, CA flag, validity and previously recorded fingerprint matched. Both sampled PostgreSQL backends reported ssl=true with the same TLS version/cipher. Upstream certificate-validation policy remains unverified; observed encryption does not establish that policy.

Runtime used the saved verify-full/sslrootcert URL through the pinned PrismaPg adapter. The session diagnostic translated only the CLI CA parameter names in memory to pg's verify-full/sslrootcert dialect. The actual Prisma **7.10.1 CLI** separately completed a reviewed BEGIN READ ONLY / identity-and-upstream-SSL assertion / ROLLBACK using the saved require/sslaccept=strict/sslcert settings. Its internal negotiated cipher was not independently instrumented. No saved TLS setting was weakened.

Connection deadlines were 10 seconds, ordinary statements 5 seconds, query deadlines 12 seconds and CLI deadline 30 seconds. Detailed metadata used a REPEATABLE READ, READ ONLY transaction. The separately reviewed 00 capture used its own READ ONLY transaction and 10-second statement timeout. All clients, transactions and child processes closed after review. No application/provider function or procedure was executed; only reviewed catalog/built-in metadata expressions and table COUNT queries were used.

## Schema and history

| Application object | Observed |
| --- | ---: |
| Tables / columns / enums | 22 / 205 / 13 |
| Primary / foreign keys | 22 / 35 |
| Explicit indexes | 59: 29 unique, 30 non-unique |
| Partial unique indexes, included above | 7 |
| Validated CHECK constraints | 14 |

Definitions matched the unchanged initial SQL and the Prisma contracts verified by the offline suite: column types/precision/nullability/defaults, ordered enum values, PK/FK names and columns, referential actions, validation/deferrability, complete explicit index definitions and predicates, and CHECK expressions. Equivalent casts, type spellings and IN/ANY formatting were normalized; financial grouping and all 14 CHECKs/seven partial predicates were also reviewed. Application tables, enum types and indexes remain owned by postgres. No unexpected public table/view, public function, application trigger or sequence was found.

All 22 bounded application-table COUNT queries returned **zero**; no record contents were retrieved. Prisma history is separate: one completed `20261120000000_initial`, one applied step, no rollback/incomplete/unexpected migration. Its checksum is `00e9084376d3d894acd2575dcc5999db2286b206b5eafd297a49cae35a5515b6`, matching the local file. There is no detected schema drift to repair.

## Hosted identities and effective permissions

| Role | Observed attributes and access |
| --- | --- |
| postgres | LOGIN, INHERIT, CREATEROLE, CREATEDB, REPLICATION, BYPASSRLS; not superuser. Database/application owner; implicit pg_database_owner membership owns public. |
| anon / authenticated | NOLOGIN, INHERIT; no superuser/create/replication/bypass flags. No application/history CRUD. |
| service_role | NOLOGIN, INHERIT, BYPASSRLS; no superuser/create/replication flags. No application/history CRUD. |
| authenticator | LOGIN, NOINHERIT; no superuser/create/replication/bypass flags. Can SET ROLE to the three API data roles through SET-enabled, INHERIT-disabled memberships. No direct application/history rights. |
| supabase_admin | Managed LOGIN superuser with full application access; preserved platform boundary. |
| supabase_auth_admin / supabase_storage_admin | LOGIN, NOINHERIT, CREATEROLE; no superuser/bypass/replication/createdb. No effective application-table privileges. Storage admin can assume authenticator. |
| supabase_read_only_user / supabase_etl_admin | LOGIN, INHERIT, BYPASSRLS and pg_read_all_data membership; effective application/history SELECT remains. ETL also has REPLICATION. These managed identities are outside the approved revocations. |
| sellio_runtime | Absent; no name collision, credentials or authentication test possible yet. |

The private inventory also records supabase_privileged_role, supabase_realtime_admin, supabase_replication_admin and all direct/indirect membership paths. postgres inherits nine roles, including API identities, pg_read_all_data, pg_monitor and supabase_privileged_role. API identities have no membership path back to postgres or managed admin/read-all identities. No role was assumed during review. These hosted relationships differ from B.2.1's simple stand-ins and bootstrap superuser.

Explicit ACLs and effective inherited permissions were inspected separately, including grant options. anon/authenticated/service_role each retain **TRUNCATE, REFERENCES, TRIGGER and MAINTAIN on all 22 application tables and _prisma_migrations**, without grant options. All those grants originate from postgres and fall within script 02's explicit revocation scope. There are no explicit column grants, additional column-only effective grants or PUBLIC application/history table grants. Supabase documents that these non-CRUD privileges are not used by its Data API, while SQL/functions can still use them. [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)

PUBLIC supplies database CONNECT/TEMPORARY and public-schema USAGE, not persistent CREATE. postgres-created public table defaults retain the same four API privileges; sequence defaults are owner-only. No conflicting global postgres table/sequence grants were found. Schema-local function defaults do not remove hardwired global PUBLIC EXECUTE. The future NOINHERIT runtime would still receive PUBLIC rights; those are separate from role memberships.

## RLS, functions and service dependencies

Current application state: **0/22 RLS enabled, 0 FORCE, zero policies**. This is the expected pre-hardening state, not unexplained drift. No existing policy conflicts with the prepared **22 SELECT + 22 INSERT + 17 UPDATE + 5 DELETE = 66**. CUSTOMER-only User insertion and historical immutability remain locally verified targets, not protections already active on the hosted privileged runtime. Backend-wide RLS still requires NestJS customer/staff authorization.

The review inspected 108 non-system function/procedure definitions or identity/security/ACL records as applicable. There are no public functions/RPC candidates, no catalog dependency between application objects and auth/storage, no cross-schema FK, and no non-internal application trigger. Eleven storage triggers and managed Auth/Storage objects were inspected as metadata only and remain untouched. Provider function bodies/dynamic hooks and future SDK flows are not comprehensively certified by catalog dependency absence.

No non-system SECURITY DEFINER function had PUBLIC execution in the captured ACLs. service_role can execute managed Storage lifecycle reconciliation and Vault create/update functions; these existing platform capabilities remain outside the application hardening scope. PUBLIC-callable functions exist in managed schemas, subject to their schema privileges. Nothing here authorizes exposing auth/storage/vault/extensions via the Data API or revoking their managed permissions.

Six enabled provider event triggers were reviewed. Four concern extension create/drop; pgrst_ddl_watch/pgrst_drop_watch notify PostgREST about schema reloads. No application-table automatic-grant or RLS-enablement hook was identified. Installed extensions are pg_stat_statements, pgcrypto, plpgsql, supabase_vault and uuid-ossp; none is changed by the prepared scripts.

No Supabase SDK, business Data API/RPC call or Auth/Storage implementation was found in current application/shared source. Planned provider integrations must still be checked when implemented. Revoking only the named public application/history objects leaves managed Auth/Storage privileges intact; externally configured clients/hooks cannot be ruled out from this repository review.

## Findings and implementation gates

| Severity | Finding / disposition |
| --- | --- |
| INFORMATIONAL (manual gate closed) | Owner confirmed project/exposure settings, saved Data API disablement and absence of external consumers. Repository dependency review and post-change connectivity passed. The unauthenticated HTTP 401 probe is inconclusive; disablement is Dashboard-attested. No known dependency blocker remains. |
| HIGH | Current runtime is the privileged postgres owner/BYPASSRLS identity; hosted financial/history immutability is not enforced for it. Address only through the approved staged role/secret cutover. |
| HIGH | Residual API non-CRUD/history grants remain. Prepared script 02 covers them; preserve the denial of CRUD during the transition. |
| MEDIUM, deferred | PUBLIC TEMPORARY/global function EXECUTE and privileged migration ownership remain approved V1 risks. Future functions require per-function execution revocation in their creation transaction. |
| MEDIUM, accepted boundary | Managed superuser/read-all identities retain platform access after hardening. Do not change them or describe the runtime role as isolating data from Supabase administrators. |
| MEDIUM, operational gate | Hosted role creation/password/login and custom-role pooler authentication are not proven by read-only catalogs. Keep NOLOGIN until approved security/secret stages and verify actual authentication before runtime cutover. |
| LOW | Local runtime/CLI file separation remains staged and is not a same-OS-account security boundary. Runtime deployment must exclude migration secrets and readable migration-secret mounts. |
| INFORMATIONAL | No detected schema drift, application rows, public RPC surface or existing application-policy collision. No security SQL correction is proposed. |

## Script compatibility and cutover

| Prepared file | Read-only assessment |
| --- | --- |
| 00-capture-state.sql | Reviewed and executed; all statements fit the metadata-only scope. |
| 01-create-runtime-role.sql | Name absent, history matches, postgres has CREATEROLE. Attributes request no elevated runtime capabilities. Actual hosted DDL/provider enforcement remains untested. |
| 02-apply-runtime-access.sql | Owners, grantors, schema ownership, API memberships and creator defaults fit the guards. No existing RLS/policy conflict or global-default blocker found. Existing-object revocations explicitly target 23 names; future defaults affect all future postgres-created public tables/sequences, including unrelated future objects. |
| 03-verify-runtime-access.sql | Reviewed, not executed against the absent role. Its exact effective ACL/policy/ownership assertions remain required after a separately approved application. |

Metadata supports compatibility, not guaranteed hosted execution. No write followed by rollback was attempted. Strong ALTER TABLE locks can block concurrent traffic; script 02 holds locks until commit. Its 5-second lock and 30-second statement timeouts are not an overall transaction deadline. An approved maintenance window, bounded operator/client execution and fail-closed recovery are still necessary. Schema reload notifications may occur after approved DDL commits.

Runtime/CLI loaders, real files and current identities remain unchanged. Runtime filtering rejects inherited migration URLs; the prepared isolated CLI loader has no runtime fallback, while the default CLI retains its documented legacy path. Future owner access continues through the session pooler; dedicated runtime access needs its own password/LOGIN and transaction-pooler verification. Do not grant privileged memberships to force authentication. On failure, keep runtime stopped/NOLOGIN as appropriate, investigate securely, and never restore postgres runtime access or unnecessary API grants.

## Capture and local verification

Evidence was captured at **2026-11-30 21:44 CST / 2026-12-01T03:44:05.692Z** in the ignored API .security-snapshots/live-20261130-review directory, file `security-snapshot-2026-12-01T03-44-05-692Z.json`. The timestamped snapshot contains relevant identity/TLS, owners, direct/column/default ACLs and grant options, effective permissions, memberships, policies, definitions/dependencies and migration metadata. It contains no credentials, password hashes, connection URLs, Auth records or Storage contents. It is **evidence, not an approved rollback script**; its unnecessary API grants must never be blindly restored. Capture a new snapshot immediately before approved implementation. Temporary query/config helpers were removed; only three non-executable JSON evidence files remain ignored.

Previously verified B.2.1 behavior remains the isolated 17.4 result (1,763 operation/fixture checks); isolated provisioning was not repeated. This review newly verified hosted 17.12 metadata and sampled TLS, not future runtime DML/authentication or Dashboard controls. Prisma validation and Client 7.10.1 generation passed; all 20 offline tests passed. Workspace lint, TypeScript checks and builds passed using Turbo cache for unchanged code. Documentation links, diff checks, snapshot ignore rules and credential-pattern checks passed. Hash comparisons confirm private env files, CLI configs, schema, migration and approved security SQL/manifest are unchanged. The existing nested-pnpm useNodeVersion warning remains unrelated. Only this record, the implementation record, runbook and database index were changed; no branch, commit or push was created.

## Completed manual checks and proposed B.2.3

The owner completed the checks below and separately saved Data API deactivation. The assistant made no Dashboard change. Retain this checklist for future setting/dependency changes:

1. Select sellio-dev in the Dashboard. In project settings, privately match its project reference to both configured pooler username suffixes. Do not send connection URLs or credentials.
2. Open [Integrations > Data API > Overview](https://supabase.com/dashboard/project/_/integrations/data_api/overview); record Enable Data API without toggling it.
3. Open [Data API > Settings](https://supabase.com/dashboard/project/_/integrations/data_api/settings); record every exposed schema, extra search path and Automatically expose new tables state. Check REST/GraphQL/RPC consumers; do not infer the toggle from current ACLs.
4. Confirm no external client, scheduled job, custom Auth hook or Storage integration requires commerce-table Data API access. Planned Auth/Storage APIs need their own later functional verification; do not inspect user records or stored objects for this check.

Seek explicit B.2.3 approval naming the project, exact SQL checksums, maintenance window, snapshot/recovery plan and credential stages. Then repeat read-only preflight/fresh capture; apply only the approved NOLOGIN creation and security transaction; run exact postconditions and capture secure state; provision separate secrets and verify custom-role pooler/TLS behavior before runtime cutover, with LOGIN activation gated by that separate approval. Data API is already disabled by the owner; do not repeat its deactivation or change other Dashboard settings. No migration replay is needed. A successful review alone authorizes none of these mutations.
