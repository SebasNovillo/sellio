# Part B.2.4.2A: runtime password provisioning

Preflight: 2026-12-01; completion: 2026-12-02 (America/Chicago). Status: **READY FOR LOGIN ACTIVATION**.

The owner authorized read-only hosted preflight and owner-performed password assignment only. The owner subsequently confirmed successful assignment/commit, preserved NOLOGIN, restored settings and closed the private session. No password has been generated, read, assigned or retained by the assistant. Assignment is owner-attested; the independent post-provisioning checks below do not inspect a password/verifier or attempt runtime authentication. LOGIN, runtime-role authentication, private-file changes, loader activation and runtime cutover remain unauthorized.

## Repository and hosted preflight

The working tree was clean. Commit `182d0fe` (`docs(database): prepare runtime credential provisioning`) contains the tracked B.2.4.1 plan. Approved SQL/manifest/schema/initial-migration hashes match the B.2.3 source pins.

Fresh read-only inspection on 2026-12-01 at approximately 20:34 CST used the existing postgres credentials on ports 6543 and 5432. It did not authenticate as sellio_runtime or change saved configuration. Both pooler routing usernames match the previously owner-confirmed sellio-dev project-reference fingerprint `51aa789eb19a9927`. PostgreSQL does not independently expose the Dashboard project display name; target identification combines that configuration match with previous owner attestation.

| Check | Independently observed result |
| --- | --- |
| Database/session | postgres database, public schema, current_user/session_user postgres, PostgreSQL 17.12, UTF8 |
| Client TLS, both endpoints | Trusted official CA fingerprint unchanged, rejectUnauthorized=true, socket authorized and explicit hostname check passed; TLS 1.3 / TLS_AES_256_GCM_SHA384 |
| Sampled upstream TLS | ssl=true, TLS 1.3 / TLS_AES_256_GCM_SHA384; identity/PID/SSL sampled in the same READ ONLY transaction |
| Runtime role | NOLOGIN, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS; no expiry |
| Membership/ownership | Unchanged roles and memberships; no runtime outgoing memberships/ownership. Existing postgres-to-runtime ADMIN=true, INHERIT=false, SET=false preserved |
| Effective access | Unchanged approved verifier 03 passed: 22-table grants, 91 column UPDATE grants on 17 tables, five DELETE targets, history/API access restrictions and 66 exact RLS policies |
| Schema | Public relation inventory, 213 columns including eight history columns, 13 enums, 72 constraints including history PK, and 82 indexes including constraint indexes match the captured B.2.3 definitions |
| Application data | COUNT-only checks: zero rows in each of 22 application tables; no business records selected |
| Migration history | Exactly the completed 20261120000000_initial entry; checksum and start/finish/step metadata unchanged |

The initial checksum remains `00e9084376d3d894acd2575dcc5999db2286b206b5eafd297a49cae35a5515b6`. All comparable SELECT sections of the approved 00 metadata capture match the B.2.3 post-implementation capture, excluding its time/backend/TLS identity row. Comparisons treat unordered result rows as sets. This is focused application/security drift verification, not a new full audit of all managed schemas or service behavior.

Connections used 10-second connection deadlines, normally 5-second statements and a 120-second outer preflight bound. Approved 00/03 retained their existing 10/15-second statement limits, within 30-second driver query deadlines. All clients closed. Metadata snapshots are ignored under `apps/api/.security-snapshots/runtime-provisioning-20261201/`; they contain no URL, password, verifier or business rows.

## Password readiness and logging review

The live server reports password_encryption=scram-sha-256. Local psql 17.4 is installed at `C:\Program Files\PostgreSQL\17\bin\psql.exe`; it supports SCRAM and interactive password entry for this PostgreSQL 17 server. Its owner-interactive hosted session is not yet tested. postgres has CREATEROLE and direct ADMIN OPTION on the existing non-superuser/non-replication target, satisfying the documented password-alteration authority without adding membership. Actual assignment remains owner-performed. [PostgreSQL ALTER ROLE](https://www.postgresql.org/docs/17/sql-alterrole.html)

Initial logging settings include log_statement=ddl, log_min_error_statement=error, log_min_messages=warning, pg_stat_statements.track=top and pgaudit.log=none. Supabase documents normal password-statement masking, but failures and query statistics can retain sensitive material. Use its transaction-local guards below with interactive psql password entry. [Official provisioning guidance](https://supabase.com/kb/troubleshooting/provisioning-credentials-without-log-exposure)

The owner separately approved a secret-free READ ONLY guard test. At approximately 20:37 CST, all five guards were accepted on the existing owner session endpoint, their effective values were verified, and ROLLBACK restored every original value. Verifier 03 passed again. No password operation or persistent setting change occurred. This establishes parameter permissions and restoration, not a universal provider-log redaction guarantee. Do not run the documentation's canary/table-writing examples.

## Exact owner-private Windows procedure

The owner has confirmed completing this procedure. Retain it as the operation record; do not repeat the password change without separate authorization.

Perform this outside Codex in a private Windows Terminal/PowerShell window, with transcription, recording, command echo/debug tracing and credential-capturing tooling disabled. If an enforced recording policy cannot be avoided safely, stop. Never paste either password into chat, SQL Editor, source, shell commands or a transcript. Do not run these steps through the assistant's captured terminal.

1. Use your trusted password manager's documented cryptographic generator to create **64 random hexadecimal characters** (256 bits), independent of postgres. Save the new secret in the manager before starting the transaction. Do not generate it with a terminal command or an online generator. Disable clipboard history/synchronization for secret entry and use expiry/clearing. If your manager cannot generate it securely, stop and resolve the private generation method.
2. Open a fresh private PowerShell session. Replace only the non-secret host/project placeholders below with the existing sellio-dev Dashboard values. The host must be the same approved shared session endpoint; do not switch to a raw direct endpoint. The admin password is entered at the hidden connection prompt. This block contains no password and changes only this temporary shell's environment:

   ```powershell
   $env:PGSSLMODE = 'verify-full'
   $env:PGSSLROOTCERT = Join-Path $env:USERPROFILE '.postgresql\sellio-supabase-ca.crt'
   $env:PGCONNECT_TIMEOUT = '10'
   $env:PGAPPNAME = 'sellio-owner-password-provisioning'
   $env:PGOPTIONS = '-c statement_timeout=10000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=300000'
   $env:PSQL_HISTORY = 'NUL'
   Remove-Item Env:PGPASSWORD, Env:PGSERVICE, Env:PGSERVICEFILE -ErrorAction SilentlyContinue
   & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X --password `
     --host '<POOLER_HOST>' --port 5432 --dbname postgres `
     --username 'postgres.<PROJECT_REF>' `
     --set=HISTFILE=NUL --set=ECHO=none --set=ECHO_HIDDEN=off `
     --set=VERBOSITY=sqlstate --set=SHOW_CONTEXT=never `
     --set=ON_ERROR_STOP=on --set=ON_ERROR_ROLLBACK=off
   ```

   psql does not load the application's env files. Use the existing admin password from its private source. Do not put it in PGPASSWORD or a connection URI. -X skips startup scripts; verify-full requires CA and hostname validation. NUL disables persistent psql history, and SQLSTATE-only errors avoid displaying detailed statement context. [psql reference](https://www.postgresql.org/docs/17/app-psql.html)
3. At the psql prompt run `\conninfo`, then this read-only identity check. Require the same intended endpoint/project, postgres/public/postgres/postgres, TLS 1.3 upstream and scram-sha-256. On any mismatch or TLS warning, quit without assigning a password.

   ```sql
   BEGIN READ ONLY;
   SELECT current_database(), current_schema(), current_user, session_user,
          current_setting('server_version') AS version,
          current_setting('server_encoding') AS encoding,
          current_setting('password_encryption') AS password_encryption,
          s.ssl, s.version AS upstream_tls, s.cipher
   FROM pg_catalog.pg_stat_ssl s WHERE s.pid = pg_backend_pid();
   ROLLBACK;
   ```

4. Start the narrowly scoped password transaction and establish the tested guards. **Enter no new password until every SET succeeds and the displayed settings match.** If anything fails, run ROLLBACK, quit and report only the SQLSTATE/stage. Do not retry with plaintext SQL or broader privileges.

   ```sql
   BEGIN;
   SET LOCAL statement_timeout = '10s';
   SET LOCAL lock_timeout = '5s';
   SET LOCAL idle_in_transaction_session_timeout = '5min';
   SET LOCAL log_statement = 'none';
   SET LOCAL log_min_error_statement = 'panic';
   SET LOCAL log_min_messages = 'fatal';
   SET LOCAL pg_stat_statements.track = 'none';
   SET LOCAL pgaudit.log = 'none';
   SELECT current_setting('log_statement') AS statement_logging,
          current_setting('log_min_error_statement') AS error_statement_logging,
          current_setting('log_min_messages') AS server_messages,
          current_setting('pg_stat_statements.track') AS query_statistics,
          current_setting('pgaudit.log') AS audit_logging,
          current_setting('password_encryption') AS password_encryption;
   ```

   Expected: none / panic / fatal / none / none / scram-sha-256. These controls suppress error logging only inside this single transaction; keep it limited to password provisioning. A five-minute idle-transaction timeout prevents leaving it open indefinitely. A timeout or disconnected session requires stopping; do not enter the password in a new unguarded session.
5. In the same transaction, confirm the target is still safe. This guard reads public role metadata only, never password verifiers:

   ```sql
   DO $check$
   BEGIN
     IF current_database() <> 'postgres' OR current_user <> 'postgres'
        OR session_user <> 'postgres'
        OR current_setting('password_encryption') <> 'scram-sha-256'
        OR current_setting('log_statement') <> 'none'
        OR current_setting('log_min_error_statement') <> 'panic'
        OR current_setting('log_min_messages') <> 'fatal'
        OR current_setting('pg_stat_statements.track') <> 'none'
        OR current_setting('pgaudit.log') <> 'none'
        OR NOT EXISTS (
          SELECT 1 FROM pg_catalog.pg_roles
          WHERE rolname = 'sellio_runtime' AND NOT rolcanlogin
            AND NOT rolinherit AND NOT rolsuper AND NOT rolcreatedb
            AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls
            AND rolvaliduntil IS NULL
        ) THEN
       RAISE EXCEPTION 'Provisioning precondition failed';
     END IF;
   END
   $check$;
   ```

   Require a successful DO response. On error, ROLLBACK and quit. No secret has been entered yet.
6. Only now type this meta-command. It names the bare database role, not the pooler username. Enter the saved new runtime password at both hidden prompts:

   ```text
   \password sellio_runtime
   ```

   Require success. On any error, ROLLBACK and quit; do not share raw output or retry automatically. The assistant must never receive the password or generated verifier. If success is uncertain after a connection loss, report uncertainty and pause; do not rotate blindly.
7. Confirm NOLOGIN before committing, then commit only the successful password assignment:

   ```sql
   SELECT rolname, rolcanlogin FROM pg_catalog.pg_roles
   WHERE rolname = 'sellio_runtime';
   ```

   Require sellio_runtime / false. Otherwise ROLLBACK and stop. If correct, run `COMMIT;` and require COMMIT success. Do not enable LOGIN or add any role options.
8. Verify settings restoration and close the session:

   ```sql
   BEGIN READ ONLY;
   SELECT current_setting('log_statement') AS statement_logging,
          current_setting('log_min_error_statement') AS error_statement_logging,
          current_setting('log_min_messages') AS server_messages,
          current_setting('pg_stat_statements.track') AS query_statistics,
          current_setting('pgaudit.log') AS audit_logging;
   SELECT rolname, rolcanlogin FROM pg_catalog.pg_roles
   WHERE rolname = 'sellio_runtime';
   ROLLBACK;
   ```

   Require ddl / error / warning / top / none, and sellio_runtime / false. Then run `\q`, close the temporary PowerShell window, and clear secret clipboard material. Do not save the runtime password into application env files yet. If original settings do not return, stop for review; do not reset role/database/global settings.
9. Reply only with a non-secret outcome, for example: **Password assigned and committed; sellio_runtime remains NOLOGIN; settings restored; session closed.** If unsuccessful, report the stage and SQLSTATE only. Never send the password, verifier, connection URL, transcript or screenshot of secret entry.

## Post-provisioning verification: completed

On 2026-12-02 the owner confirmed: password assigned and committed; sellio_runtime remains NOLOGIN; settings restored; session closed. The repository was clean at resumption; commit `35626ec` (`docs(database): document runtime password provisioning procedure`) contains the owner procedure and preflight documentation. No unexpected changes were present.

Fresh read-only verification finished on 2026-12-02 at **21:21:26 CST** (2026-12-03T03:21:26.023Z). Both existing administrative connections (6543/5432) authenticated as postgres and matched the previously owner-confirmed project-reference fingerprint. Each client validated the pinned trusted CA and hostname, with authorized=true and TLS 1.3 / TLS_AES_256_GCM_SHA384. Backend PID, identity and pg_stat_ssl were sampled together within each READ ONLY transaction; both upstream samples reported ssl=true with the same protocol/cipher. PostgreSQL remains 17.12, UTF8, database postgres, schema public, current_user/session_user postgres.

The unchanged read-only verifier 03 passed. All comparable sections of approved capture 00 match the immediate pre-password baseline, excluding its time/backend/TLS identity row. Full public relation/column/enum/constraint/index inventories, role attributes/memberships and migration metadata match the saved preflight. Enum label order is preserved in this comparison. The approved owner/ACL/default/RLS state remains intact: 66 policies, 91 allowed UPDATE columns on 17 tables, five DELETE targets, restricted history/API access, and no runtime ownership/outgoing memberships. sellio_runtime is still NOLOGIN, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS with no expiry.

COUNT-only inspection found zero rows in all 22 application tables. The single completed initial migration, its checksum and start/finish/step metadata are unchanged. Effective logging settings equal the pre-password baseline: log_statement=ddl, log_min_error_statement=error, log_min_messages=warning, pg_stat_statements.track=top and pgaudit.log=none; password_encryption remains scram-sha-256. This independently verifies current restoration, not every event during the owner's private operation.

Fresh non-secret evidence is retained in the ignored `apps/api/.security-snapshots/runtime-provisioning-20261201/post-provisioning-20261202.json`, separately from preflight/guard-test evidence. Connection/query/overall deadlines remained 10/30/120 seconds, ordinary statements 5 seconds, and approved 00/03 limits 10/15 seconds. Every client closed. No password hashes, application records or private URLs were queried/retained; no runtime-role authentication or new logging-guard change was attempted. These checks use node-postgres against the existing owner endpoints, not a new Prisma CLI-engine authentication test.

Keep all prior boundaries: no role/security script replay, LOGIN, private-file change, loader activation, Prisma/schema/migration edit, Dashboard change or privileged runtime fallback. A discrepancy stops progression. Provider-internal certificate-validation policies and unexamined third-party logging remain outside these observations; owner-side recording controls are a prerequisite.

## Local validation and stop point

Prisma validation, fresh Client generation (7.10.1), all 20 existing offline tests, workspace lint, TypeScript checks and builds passed. Workspace tasks used existing Turbo cache; the database suite regenerated/compiled locally. The existing nested-pnpm useNodeVersion warning remains non-fatal. No isolated cluster was started.

All 30 relative links in the five changed Markdown documents resolve. Git diff/new-document whitespace and credential-pattern checks passed, including both retained JSON evidence files; pattern checks are not a universal secret detector. Hash comparisons confirm all 86 protected non-Markdown tracked/private-environment paths unchanged. Snapshots and private env files remain ignored. Temporary operator helpers were removed; only non-executable JSON evidence is retained. No credentials, source/configuration, schema, migration, access SQL, manifest, dependencies or private files changed. No commit, branch or push was created.

Completion validation on 2026-12-02 repeated Prisma validation, fresh Client generation, all 20 offline tests, workspace lint, TypeScript and builds successfully. Workspace tasks reused local Turbo cache. All 33 relative links, including seven heading anchors, resolve across the five updated documents. Secret-pattern/whitespace checks passed for those documents and all three retained JSON snapshots. All 86 protected paths match hashes captured at resumption; private files, default CLI config and runtime code are unchanged. The temporary post-check helper was removed, all hosted clients closed, and no database write, LOGIN, runtime authentication, branch, commit or push occurred in this verification task.

**READY FOR LOGIN ACTIVATION.** Owner-confirmed assignment and independent post-provisioning verification are complete. This is readiness only: the role remains NOLOGIN. Stop before LOGIN or runtime-role authentication; those operations require separate explicit owner approval. Private credential separation, default CLI-loader activation and NestJS runtime cutover remain future approved work. The API still uses its existing privileged postgres configuration.

## Part B.2.4.2B: LOGIN activated; owner authentication completed

On 2026-12-07 the owner explicitly authorized LOGIN activation and read-only authentication/security verification. The working tree was clean; commit `72a6c2b` contains the completed password-provisioning documentation. Fresh focused read-only preflight matched the saved post-provisioning schema, history, exact security capture, role attributes/memberships and empty-table counts. The unchanged verifier 03 passed.

`ALTER ROLE sellio_runtime LOGIN;` committed at **2026-12-07 21:15:00.507 CST** (2026-12-08T03:15:00.507Z). Role metadata was compared inside the transaction: LOGIN was the only changed attribute. Post-activation read-only inspection again passed verifier 03 and exact metadata comparisons, allowing only that one change. Grants, memberships, ownership, 66 policies, schema, migration checksum/history and all 22 empty tables are unchanged. Both existing postgres endpoints authenticated with strict pinned-CA/hostname verification; client and same-transaction sampled upstream connections used TLS 1.3 / TLS_AES_256_GCM_SHA384. The administrative session/migration endpoint remains functional; no new Prisma CLI-engine authentication test is claimed. All operator connections closed.

Non-secret preflight/activation/post evidence is ignored under `apps/api/.security-snapshots/runtime-activation-20261207/`. The owner-private `runtime-auth-readonly.sql` in that directory checks actual runtime identity and upstream TLS within transactions, reuses unchanged verifier 03, checks current-user row_security_active on 22 tables and empty counts, and requires a real migration-history permission denial (SQLSTATE 42501). Administrative privileges are checked through effective ACLs and role attributes; no CREATE/GRANT or other write is attempted to test denial. RLS eligibility is not proof of business authorization or write behavior. Inherited PUBLIC TEMPORARY and deferred global EXECUTE remain existing accepted limitations. [PostgreSQL privilege/RLS inquiry functions](https://www.postgresql.org/docs/17/functions-info.html#FUNCTIONS-INFO-ACCESS-TABLE)

**Owner-confirmed runtime authentication:** on 2026-12-07 the owner reported SELLIO_RUNTIME_AUTH_PASS, exit code 0, client TLS 1.3, both PostgreSQL identities sellio_runtime, upstream TLS 1.3 and a closed terminal. The owner ran the [private transaction-pooler command](database-access-runbook.md#owner-private-runtime-authentication) with the existing KeePassXC password. The script's pass marker requires the approved effective-privilege/RLS assertions, active RLS on all 22 tables, empty-table counts and an actual history-read denial (42501). These runtime-session observations are owner-performed/attested, not an assistant authentication or captured transcript. The password was never supplied to the assistant.

**Independent completion checks:** fresh administrative read-only verification finished at **2026-12-07 22:22:32.023 CST** (2026-12-08T04:22:32.023Z). Both existing admin endpoints retained the expected project fingerprint, postgres/public/postgres identities, PostgreSQL 17.12/UTF8 and verified client/upstream TLS 1.3 / TLS_AES_256_GCM_SHA384. Verifier 03, approved capture sections, full public schema definitions, role attributes/memberships, logging settings and migration history match the post-activation snapshot exactly. All 22 application tables remain empty. LOGIN is still the only difference from the pre-activation security baseline. The admin session/migration endpoint is functional; the actual Prisma CLI engine was not retested. Every client closed. Non-secret completion evidence is saved separately as ignored `runtime-activation-20261207/completion.json` beside the preflight/activation/post snapshots.

**READY FOR RUNTIME CUTOVER.** No activation/authentication blocker remains within B.2.4.2B. Stop before changing private environment files, enabling the migration-only loader or cutting over NestJS; those operations need separate explicit approval. The API still uses its existing privileged postgres configuration. Production secret/artifact isolation, business authorization, deferred function/TEMPORARY access and provider-internal certificate-validation policies remain outside this phase. If a later failure requires recovery, use the approved NOLOGIN path and close affected clients; do not broaden permissions or weaken TLS. NOLOGIN does not terminate established sessions or prove pooler cache invalidation.

Existing automated checks passed: fresh Prisma Client generation and all 20 offline database/environment/security tests, workspace lint, TypeScript and builds (workspace tasks used existing local Turbo cache). All 23 relative links/five heading anchors and the runtime script's verifier include resolve; whitespace and credential-pattern checks passed. All 86 protected source/configuration/security/migration/private-environment paths are unchanged. The existing nested-pnpm warning remains non-fatal. Three existing Markdown documents were updated, with no new planning document, branch, commit or push. The temporary mutation-capable operator was removed; retained operational files are non-secret JSON evidence and the necessary owner-read-only authentication SQL. No runtime password was requested, generated, read or captured.

Completion validation repeated fresh Client generation, all 20 offline tests, workspace lint, TypeScript and builds successfully. Current documentation checks cover 24 relative links/six heading anchors across the same three modified documents; no whitespace or credential-pattern findings occurred in those documents or the five retained JSON/SQL evidence files. All 86 protected paths still match the pre-activation local baseline. The temporary completion helper was removed. No further database mutation, private-file change, loader activation, application credential cutover, commit or push occurred after the owner's authentication confirmation.

## Part B.2.4.3: runtime cutover implementation

On 2026-12-09 the owner authorized runtime/migration credential separation, startup identity validation, default CLI activation and read-only hosted/app verification. The working tree was clean at commit `cbe5205`. Focused hosted preflight matched the B.2.4.2B completion snapshot, including LOGIN with restricted flags, exact security/schema/history, unchanged logging, strict client/upstream TLS 1.3 and 22 empty application tables. No database mutation was needed.

Runtime and CLI now validate separate routing/TLS/credential policies. Nest refuses administrative URLs, migration keys in runtime files or inherited migration secrets; startup verifies both actual identities and restricted privileges/upstream TLS in a bounded READ ONLY Prisma transaction before listening. Failure closes pools and exposes static errors. The default Prisma config delegates to the isolated loader and cannot read runtime files or fall back to runtime credentials. Existing admin DIRECT_URL was moved without printing it into ignored .env.migrations.local; the runtime file's owner URL/migration key was removed and a restricted-role URL prepared with a password token. The owner privately replaced that token and confirmed saving/closing the editor without providing the URL/password to the assistant. Endpoint/CA parameters were preserved.

The actual default Prisma CLI successfully ran read-only owner identity, upstream TLS and initial-history assertions from its new private file. All 23 updated offline tests passed, including context isolation/missing credentials, URL/TLS overrides, privileged/unexpected identity rejection and startup cleanup. Fresh --force workspace type checks/builds passed with zero cached tasks; schema validation and client generation passed. Workspace lint passed after excluding ignored private operator artifacts. No dependencies were added; Prisma/client/adapter remain pinned to 7.10.1. The isolated SQL runner now uses direct Prisma Client rather than bypassing hosted service validation; it was compiled but not executed because its bootstrap applies a migration.

**Actual application verification completed:** the normal AppModule and real PrismaService started on port 4000 after the startup guard. Same-transaction identity/pg_stat_ssl inspection reported database postgres, schema public and current_user/session_user sellio_runtime, with upstream TLS 1.3 / TLS_AES_256_GCM_SHA384. A diagnostic TLS hook on the actual driver observed authorized=true, configured CA, strict rejection enabled, successful hostname verification and client TLS 1.3 / the same cipher. Runtime configuration and process environment contained no migration credentials. Reusing the unchanged verifier 03 DO block through Prisma passed; row_security_active was true for all 22 tables, all 22 Prisma model counts were zero, and a separate read-only Prisma history query failed with underlying 42501. No administrative command/write was attempted; administrative privileges were denied by effective ACL/role assertions. Existing `/api/health` returned HTTP 200 and the expected body. The application and pools then closed normally. This independently verifies the real NestJS/Prisma runtime, beyond earlier owner-performed psql tests; it does not implement business authorization or prove future write workflows.

The final admin read-only comparison matched preflight exactly: public relations/columns/ordered enums/constraints/indexes, roles/memberships/owners, approved ACL/default/policy captures, original logging and unchanged completed initial migration/checksum. All application tables remain empty. CLI/runtime/admin evidence is ignored under `apps/api/.security-snapshots/runtime-cutover-20261209/`; no additional planning/report document was created. No database mutation, new migration, grant/policy change, password exposure or business feature occurred.

**DATABASE INFRASTRUCTURE COMPLETE.** Runtime uses the restricted role and CLI uses the isolated owner context. This is local development credential-context isolation, not an operating-system boundary against the shared local account. Production must exclude migration files/secrets from API artifacts and secret bindings. Existing PUBLIC TEMPORARY/global EXECUTE, provider-internal certificate-validation policy and service-level customer authorization limitations remain deferred. Further migrations/security changes, production deployment and Git commits require their own explicit approval; no commit/branch/push was created.

Final review: 42 relative documentation links/seven heading anchors resolve across six updated documents. Diff whitespace and credential-pattern checks passed, including the four retained non-secret JSON evidence files. Both private env files remain ignored and both examples remain tracked with blank values. Hash checks confirm all approved Prisma schema/migration/security SQL/manifest files, package/lockfiles and frontend source are unchanged. Fresh Next builds regenerated tracked next-env references; those unrelated generated edits were reviewed and restored to their exact initial bytes. Temporary diagnostic helpers were removed after use; the API verification listener and all clients/pools are closed. Suggested commit summary (not executed): `feat(api): isolate database credentials and validate runtime startup`.
