# Part B.2.3: live database security implementation

Date: **2026-11-30 (America/Chicago)**. Status: **READY FOR RUNTIME CREDENTIAL PROVISIONING**.

The owner explicitly authorized the reviewed role/access SQL in sellio-dev. Scripts 01 and 02 committed, and the unchanged read-only verifier 03 passed. The dedicated role remains **NOLOGIN**, without password provisioning or credential cutover. This record grants no approval for those subsequent operations.

## Target and fresh preflight

Both configured endpoints matched the previously owner-confirmed project reference, recorded only by SHA-256 prefix `51aa789eb19a9927`. Authentication reported database postgres, schema public, current/session role postgres, PostgreSQL **17.12**, UTF8. Ports remained transaction 6543 and session 5432. The trusted official CA, certificate and hostname verification passed; both client sockets and sampled upstream backends reported **TLS 1.3 / TLS_AES_256_GCM_SHA384**. Upstream certificate-validation policy remains independently unverified. Saved connection settings were not changed.

The working tree contained the four documentation changes from B.2.2; they were preserved. Hashes for the SQL, manifest, schema and initial migration matched the saved reviewed baseline following B.2.1. Fresh inspection matched **32 metadata sections** from B.2.2, including schema/history, roles/memberships, ACLs/defaults, policies, functions/triggers and managed dependencies. All 22 application tables were empty, sellio_runtime was absent, and no other backend held application-relation locks. Preflight and capture were repeated immediately before execution. There was no unexpected state requiring a new security decision.

Owner-confirmed Data API deactivation and absence of external Data API consumers remained the accepted manual evidence. No Dashboard action or further Data API probe was performed during implementation. The earlier unauthenticated HTTP 401 remains inconclusive as independent deactivation evidence.

## Executed scripts and timing

| Script | Result |
| --- | --- |
| [00-capture-state.sql](../../apps/api/prisma/security/00-capture-state.sql) | Executed in its explicit READ ONLY transaction before mutation and after final verification |
| [01-create-runtime-role.sql](../../apps/api/prisma/security/01-create-runtime-role.sql) | Committed 2026-11-30 **22:29:36.062 CST** / 2026-12-01T04:29:36.062Z |
| [02-apply-runtime-access.sql](../../apps/api/prisma/security/02-apply-runtime-access.sql) | Committed **22:29:36.232 CST** / 2026-12-01T04:29:36.232Z, one transaction |
| [03-verify-runtime-access.sql](../../apps/api/prisma/security/03-verify-runtime-access.sql) | Passed immediately after application and during final non-mutating verification |

The unchanged 5-second lock and 10/30-second statement limits applied to write scripts, with a 60-second outer execution deadline per write script. Connection deadlines were 10 seconds. No write timeout or SQL failure occurred. No write script was replayed, no policy was replaced, and no permission was broadened to pass verification. The existing migration was not replayed; this is an operational security deployment outside Prisma's migration history.

| Approved file | Executed/reviewed SHA-256 |
| --- | --- |
| 00 | b642c217d3ccdcca29c8ab78ffc85652faef105c27ec212c083a740744442063 |
| 01 | 08fd578d9cd8037244710484daa2950e7d56f078c437d2bbfae20fbe7b5fb794 |
| 02 | fcbd22ca025be51edd15ed1832f0a86bda1e6bc04048f81a48640d558aa34705 |
| 03 | 6bd47489be8b7cfe22884e55477d1bafa31abe71326d684779f706c49e28db5e |
| Access manifest | 4e6aebb2af70f539e519d03303b44654cefa591c9cfa2dc0d3eed1d76da14fbd |

## Applied role, privileges and policies

sellio_runtime is **NOLOGIN, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS**. It owns no application object and has no outgoing role memberships. PostgreSQL recorded the anticipated creator-administration relationship: postgres is a member of sellio_runtime with ADMIN=true, INHERIT=false, SET=false, grantor supabase_admin. Existing memberships were unchanged; API identities cannot assume/inherit the runtime role. No password was generated, assigned or captured.

| Control | Hosted verification |
| --- | --- |
| Database/schema | Explicit CONNECT on postgres and USAGE on public; no persistent CREATE |
| SELECT / INSERT | Granted on each of 22 application tables |
| UPDATE | **91 column grants across 17 tables**, matching the manifest; no table-wide UPDATE or grant options |
| Immutable columns | Effective UPDATE checks matched all **205 columns**: 91 allowed, 114 denied |
| DELETE | Only address, product_category, product_image, variant_option_value and cart_item |
| Prohibited privileges | No runtime TRUNCATE, REFERENCES, TRIGGER, MAINTAIN or application-object ownership |
| Migration history | No runtime/API-facing table or column access to _prisma_migrations |
| API residuals | All table/column privileges revoked on exactly the 22 application tables plus history for PUBLIC/anon/authenticated/service_role/authenticator |
| Future defaults | postgres-created public tables/sequences grant no automatic runtime/API privileges; other creators/schemas and function defaults preserved |
| RLS | Enabled on **22/22** application tables; **FORCE=false** throughout |
| Policies | **22 SELECT + 22 INSERT + 17 UPDATE + 5 DELETE = 66**, addressed only to sellio_runtime |

Verifier 03 checked exact policy names, roles, commands, permissiveness, USING/WITH CHECK expressions and effective ACLs. User INSERT requires CUSTOMER. Role/authentication identity columns, historical financial snapshots, order addresses/items, inventory movements, stable checkout inputs and payment-event receipt identity remain outside the approved UPDATE/DELETE scope. Initial input correctness, customer authorization, lifecycle transitions and accounting transactions remain future NestJS service responsibilities.

These hosted results are catalog/permission assertions. No runtime LOGIN, SET ROLE impersonation, live INSERT/UPDATE/DELETE/TRUNCATE test or seed data was used. Actual CRUD/Prisma behavior was previously tested on isolated PostgreSQL 17.4 in [B.2.1](isolated-security-verification.md), not repeated against hosted application data.

## Integrity, service boundaries and comparison warning

The **22 models/tables, 205 application columns, 13 enums, 22 PKs, 35 FKs, 59 explicit indexes (including seven partial unique indexes), and 14 CHECKs** retain their reviewed definitions and ownership. Column definitions, enums, constraints and indexes matched the immediate pre-application snapshot. All application tables remained empty. Prisma history still contains only the completed initial migration, with checksum `00e9084376d3d894acd2575dcc5999db2286b206b5eafd297a49cae35a5515b6` and unchanged completion/step metadata.

Existing roles/memberships, non-public schema ACLs/owners, functions/execution permissions, extensions, sequences, triggers, event triggers and cross-schema FKs matched the captured state. Existing database/schema grants were preserved while adding only runtime CONNECT/USAGE. Managed administrator/read-all access remains the approved platform boundary. No Auth/Storage records, contents or credentials were read, and their service behavior was not functionally tested.

An auxiliary post-implementation comparison initially flagged managed sequence permissions. All mutation stopped; read-only diagnosis proved the same **39 existing-role privilege rows** were present with identical values and only different ordering. The temporary comparison was corrected to compare these rows as a set. The approved SQL and verifier were unchanged. Final read-only verification and managed-metadata comparison passed. No database correction, insecure ACL restoration or write-script retry occurred; no write transaction required recovery.

## Snapshots and recovery status

Ignored evidence is under `apps/api/.security-snapshots/live-implementation-20261130/`. Fresh source pins, full catalog comparisons, approved 00 captures, execution ledger, role flags and final verification/receipt are retained there. Immediate pre-application capture was **22:29:36.001 CST**; final approved capture was **22:31:26.760 CST**. Metadata records include UTC timestamps, sellio-dev/project fingerprint and evidence-only purpose; they contain no connection strings, passwords, password hashes, tokens or application records. Temporary operator helpers are removed after final review to prevent accidental replay.

The documented fail-closed recovery plan was applicable: leave the role NOLOGIN on failure, roll back an active failed security transaction, inspect committed state and keep unnecessary API privileges revoked. No database rollback/restoration was needed. Pre-hardening snapshots are evidence and must never be blindly restored as grants or used to return the API to privileged access after a future cutover. Capture fresh state before any separately authorized credential work.

## Validation and remaining approval gate

| Local check | Result |
| --- | --- |
| Prisma validation / Client generation | PASS; pinned 7.10.1, offline |
| Existing offline infrastructure/security tests | **20 passed** |
| Workspace lint / TypeScript / builds | PASS; unchanged tasks used local Turbo cache; API build ran freshly |
| Documentation links / Git diff / new-file whitespace | PASS |
| Secret-pattern checks on changed files and retained evidence | PASS, no findings |
| Snapshot/evidence ignore rules | PASS; only non-executable JSON remains in the private operation directory |
| Protected-file hashes | PASS; private env files, Prisma configs/schema/initial migration, approved SQL and access manifest unchanged |
| Connections | All operation/verification clients closed; no background operator remains |

The existing nested-pnpm useNodeVersion warning remains unrelated; no tool/dependency upgrade was made. Isolated database provisioning was not repeated. Hosted non-mutating verification is distinct from the earlier isolated CRUD tests.

Created this implementation record. Updated the security record, runbook, database index, historical hosted review, Supabase connection documentation, ADR-011 implementation status, system architecture security status and security-directory README. Only Markdown files changed in the repository; the earlier uncommitted B.2.2 documentation work was preserved. No application code, package/lockfile, branch, commit or push was changed/created.

**The current NestJS runtime still authenticates as postgres and bypasses RLS.** Its private files, migration credentials and default Prisma CLI loader remain unchanged. The restricted role is prepared but inactive. Global PUBLIC EXECUTE, inherited PUBLIC TEMPORARY, privileged V1 migration ownership and managed administrative/read-all access remain documented deferred/accepted risks. Backend-wide RLS does not implement per-customer authorization.

The next separately approved task should cover: secure runtime password provisioning, isolated runtime/migration secret files and deployment bindings, removal of migration secrets from runtime scope, default CLI-loader cutover, staged LOGIN activation, bounded custom-role session/transaction pooler/TLS verification, and runtime credential/pool recycling with fail-closed recovery. Authentication compatibility remains untested until that phase. No further Dashboard change, migration, role redesign or global privilege revocation is implied.

**Stop point: READY FOR RUNTIME CREDENTIAL PROVISIONING.** Explicit owner approval is required before provisioning credentials, enabling LOGIN or cutting over runtime access.
