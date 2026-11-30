# Part B.2.1 isolated database security verification

Date: 2026-11-29. Scope: disposable local PostgreSQL only. No connection to sellio-dev, Dashboard change, live credential cutover or live SQL execution was authorized or performed.

## Environment and isolation

Docker and Compose commands were not found on PATH or in the standard Docker installation locations; a Docker engine could not be verified. PostgreSQL server/client utilities were available under the existing PostgreSQL 17 installation, outside PATH. An unrelated postgresql-x64-17 service was running and was not connected to, stopped or modified. No system-level software was installed.

Selected server: native Windows PostgreSQL **17.4**, UTF8, a fresh initdb cluster per run. This differs from hosted PostgreSQL **17.12** and does not establish patch-version parity. The disposable server bound only to 127.0.0.1 on an automatically allocated free port, database postgres, independent random owner/runtime credentials and SCRAM authentication. No real environment file was loaded by the integration harness. The generated cluster name, server address/port, database, role and owner-visible data directory had to match before tests or migration deployment.

The runner without its explicit opt-in flag was rejected without creating a cluster. Credentials/configs, database files and private ACL snapshots existed only in the ignored .security-snapshots test directory. The installed binary directory supplied by the operator must be trusted. Same-OS-account filesystem access remains a local limitation.

## Initial migration and prepared SQL

Pinned Prisma **7.10.1 migrate deploy** applied the unchanged initial migration through a generated isolated config, not prisma.config.ts or the real migration-secret loader. The applied checksum matched `00e9084376d3d894acd2575dcc5999db2286b206b5eafd297a49cae35a5515b6`.

| Application inventory | Observed |
| --- | ---: |
| Tables | 22 |
| Enums | 13 |
| Primary keys | 22 |
| Foreign keys | 35 |
| Explicit indexes, excluding primary-key indexes | 59 |
| Partial unique indexes, included above | 7 |
| CHECK constraints | 14 |

Prisma history was inspected separately: one successful initial migration, no rollback, unchanged after testing. Its table and indexes were excluded from application inventory counts.

All four prepared scripts executed unchanged: baseline capture, guarded NOLOGIN role creation, transactional access/RLS installation and catalog verification. No approved permission design, schema, migration or security SQL correction was required. A deliberate replay of role creation failed closed. Injecting a test-only failure after the first revoke rolled back the access transaction and preserved baseline RLS/grants; the unmodified script subsequently succeeded. An unrelated public table's owner/ACL remained unchanged.

## Complete permission matrix

Authenticated sellio_runtime inserted valid fixtures and selected rows in all 22 tables. Every one of the **205** application columns was tested with an UPDATE against existing valid rows: **91 allowed**, **114 denied with PostgreSQL 42501**. The no-op assignments isolate column permissions from data-integrity validation; separate Prisma tests changed representative allowed values. All five permitted deletions returned a real row and were rolled back. All 17 prohibited table deletions and all 22 TRUNCATE attempts were rejected.

| Table | Allowed UPDATE columns tested | Denied UPDATE columns tested | DELETE |
| --- | ---: | ---: | --- |
| user | 4 | 4 | Denied |
| address | 10 | 3 | Allowed |
| brand | 3 | 2 | Denied |
| category | 5 | 2 | Denied |
| product | 6 | 2 | Denied |
| product_category | 0 | 3 | Allowed |
| product_image | 5 | 3 | Allowed |
| product_option | 3 | 3 | Denied |
| product_option_value | 3 | 3 | Denied |
| product_variant | 7 | 4 | Denied |
| variant_option_value | 0 | 3 | Allowed |
| inventory_item | 3 | 2 | Denied |
| inventory_reservation | 2 | 7 | Denied |
| inventory_movement | 0 | 9 | Denied |
| cart | 5 | 2 | Denied |
| cart_item | 2 | 4 | Allowed |
| checkout_attempt | 9 | 9 | Denied |
| order | 10 | 13 | Denied |
| order_item | 0 | 13 | Denied |
| order_address | 0 | 11 | Denied |
| payment | 10 | 6 | Denied |
| payment_event | 4 | 6 | Denied |

CUSTOMER insertion succeeded; MANAGER/ADMIN insertion failed RLS checks. Role/auth identity changes, stable checkout/idempotency fields, order financial snapshots, historical addresses/items/movements and payment-event receipt identity were protected by the approved column/deletion restrictions. Accepted initial financial inputs, customer ownership, state-transition validity, reconciliation decisions and stock-accounting transactions remain NestJS invariants; these permissions do not implement those services.

## Role, ACL and RLS evidence

The runtime role began NOLOGIN with no memberships or application ownership. Actual runtime authentication used a temporary password only after local activation. Superuser, create-role/database, replication, bypass and inherit flags were false. Tests denied migration-history operations, permanent schema/table/database creation, role creation/assumption, ownership changes, ALTER/DROP, disabling RLS and TRUNCATE. An attempted self-grant did not add permission; its effective column ACL remained false.

The exact catalog verifier checked column allowlists, effective API/runtime privileges, PUBLIC ACL removal, defaults, ownership, memberships and policy definitions. PostgreSQL revocation includes corresponding column privileges, as documented in the [PostgreSQL 17 REVOKE reference](https://www.postgresql.org/docs/17/sql-revoke.html); the test baseline included residual column grants and verified their removal.

The policy inventory was exactly **22 SELECT + 22 INSERT + 17 UPDATE + 5 DELETE = 66**. Target role, command, permissiveness, USING and WITH CHECK definitions matched the approved design, including CUSTOMER-only User INSERT. These policies are backend-wide, not customer-level authorization.

Local anon/authenticated/service_role/authenticator equivalents could not perform application CRUD/TRUNCATE or migration-history CRUD. API INSERT tests used independent synthetic graph prefixes and owner-validated candidate rows, so permission errors could not be mistaken for invalid foreign keys, uniqueness or CHECK failures. Separately, temporary User CRUD grants demonstrated row-denial for non-bypass identities and bypass behavior for service_role. Those grants were revoked and the exact verifier passed again. RLS must never be relied on to constrain BYPASSRLS roles.

Future postgres-created tables/sequences received no runtime/API grants. A test function explicitly revoked PUBLIC/API/runtime execution in its creation transaction and effective access was denied. PUBLIC TEMPORARY remained usable, as intentionally deferred. Global PUBLIC EXECUTE defaults were not revoked; existing callable functions and SECURITY DEFINER/search_path behavior still require review before exposing data.

## Prisma and credentials

The existing PrismaService connected with only the synthetic runtime DATABASE_URL and verified the cluster marker. Native generated queries passed representative reads, nested customer/address creation, RETURNING, mutable-field updates, upsert create/update paths, permitted deletion, transaction commit/rollback and catalog, inventory, checkout, order and payment processing updates. No permission broadening was needed.

Expected restricted ORM writes surfaced **P2039**, with `meta.driverAdapterError.cause.originalCode = 42501`. The test requires both values. Prisma documents P2039 as its catchable fallback for unmapped driver errors in its [official changelog](https://www.prisma.io/changelog/2026-04-27). Future backend error handling must inspect the underlying cause and avoid leaking raw query/connection details; P2039 alone is not evidence of a permission denial.

Existing synthetic environment tests verify missing runtime configuration fails safely, migration-file exclusion, inherited migration URL rejection, unchanged strict TLS URL bytes, and no migration-loader fallback to runtime credentials. The real loader entry point, private files and actual runtime/migration identities were not changed.

## Recovery, cleanup and validation

Baseline and secured ACL/policy/ownership metadata were captured privately. A deliberately introduced API SELECT grant was detected by the verifier; revoking it restored the exact captured secure ACL and all postconditions passed. Recovery did not restore unnecessary API privileges or privileged runtime access. The local transaction failure test and this scoped secure-state recovery do not replace a real environment-specific operational rollback review.

Every attempted integration run closed clients and removed only its owned cluster directory after stopping its explicit data directory. No disposable server, credential, generated secret config or private snapshot is retained. The reusable code and this non-sensitive record remain. Host/process interruption is still a manual cleanup risk covered by the runbook.

The final integration run passed **1,763 counted operation/fixture assertions**, plus catalog and identity assertions. The earlier successful pass was strengthened with independently owner-validated API insert candidates; the final count includes those synthetic fixture checks. The initial test-harness corrections concerned inet address formatting and the observed Prisma error mapping, not permission changes. All prepared SQL remained unchanged.

| Validation | Result |
| --- | --- |
| Prisma schema validation and Client 7.10.1 generation | PASS, offline |
| Existing infrastructure/environment/security suite | 20 passed |
| Isolated PostgreSQL security integration | PASS, complete 22-table/205-column matrix |
| Explicit opt-in guard | PASS, missing opt-in created no cluster |
| Workspace lint, TypeScript and builds | PASS; unchanged workspace tasks used local Turbo cache |
| Documentation links and Git diff checks | PASS |
| Credential-pattern and ignore checks | PASS, no findings; real env/private snapshots ignored |
| Protected-file hash comparison | PASS, private env files, default CLI config, schema and initial SQL unchanged |
| Security SQL, manifest and lockfile diff | Unchanged |
| Disposable resources | No remaining isolated cluster directories; owned servers stopped and connections closed |

No dependencies were added. The existing nested-pnpm useNodeVersion warning is unrelated to this security change. No branch, commit or push was created.

## Repository changes

| File | Change |
| --- | --- |
| [isolated-cluster.ts](../../apps/api/test/isolated-cluster.ts) | New native-cluster lifecycle, identity checks, isolated migration deployment and guarded cleanup |
| [isolated-fixtures.ts](../../apps/api/test/isolated-fixtures.ts) | New deterministic synthetic graph and independent valid insert candidates |
| [isolated-security.ts](../../apps/api/test/isolated-security.ts) | New opt-in SQL, API-role, RLS, recovery and Prisma integration runner |
| [API package.json](../../apps/api/package.json) | New explicit test:security:isolated command; existing offline runner remains separate |
| [Root README](../../README.md) | Documents opt-in command |
| [Database README](README.md) | Links this record |
| [Security implementation record](database-access-security.md) | Adds separately authorized local testing status |
| [Operational runbook](database-access-runbook.md) | Adds executable local workflow and cleanup/isolation requirements |
| This verification record | New non-sensitive results and complete permission-matrix evidence |

## Hosted differences and Part B.2.2 gates

Local native PostgreSQL used a bootstrap superuser owner and simple API-role stand-ins, not Supabase's managed ownership, role memberships, creator defaults, hooks or platform services. It used unencrypted loopback transport, not Supavisor transaction/session pooling or hosted TLS. No live pooler authentication, upstream transport/certificate policy, Data API enablement/exposure, Auth, Storage, hosted role-creation restrictions or Dashboard dependency was verified here. Hosted object drift and indirect function execution remain unverified. Consider a 17.12 isolated rerun if exact patch parity is required; no software upgrade was performed.

Part B.2.2 must begin with separate owner approval for hosted security review/read-only preflight. Verify project/TLS identity, owner capabilities, schema drift, effective inherited/PUBLIC privileges, functions and fresh snapshots; review Data API/Auth/Storage dependencies. Review the exact SQL and environment-specific recovery plan before seeking execution approval. Only then may separately authorized role creation, grants/RLS, password provisioning, custom-role pooler checks, isolated secret deployment, login activation and runtime cutover proceed. Dashboard changes need their own approval. The application remains on its existing runtime identity until that cutover.

**Readiness: READY FOR LIVE SECURITY REVIEW.** Local verification has no unresolved permission-matrix discrepancy. Hosted differences, fresh environment-specific snapshots, Data API/function review and explicit owner approval remain gates before live security execution. A local success never authorizes a hosted mutation.
