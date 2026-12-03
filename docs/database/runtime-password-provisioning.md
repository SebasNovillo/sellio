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
