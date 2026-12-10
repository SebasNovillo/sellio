# Sellio

Sellio is a portfolio-quality electronics e-commerce platform demonstrating professional full-stack engineering. It contains two independent frontend applications, a shared REST API, a secured database foundation and backend authentication/profile endpoints. Product catalog, cart, checkout, payments and admin business features remain reserved for later tasks.

## Stack

- Frontends: Next.js App Router, React, TypeScript, Tailwind CSS, ESLint.
- Backend: Node.js, NestJS, REST, OpenAPI / Swagger.
- Workspace: pnpm 10, Turborepo, shared TypeScript and ESLint configuration.
- Database foundation: PostgreSQL Prisma schema/client (22 models); the initial migration is applied and verified in sellio-dev. See the [deployment verification record](docs/database/initial-migration-verification.md). Identity uses Supabase Auth; Storage and Stripe test mode remain future integrations.
- CI: GitHub Actions runs installation, linting, TypeScript checks, and production builds.
- Infrastructure, cryptographic and isolated HTTP authentication tests use Node's built-in runner. Playwright browser flows remain planned.

## Structure

```text
apps/
  storefront/       # Next.js, port 3000
  admin/            # Next.js, port 3001
  api/              # NestJS, port 4000
packages/
  ui/               # One shared heading to verify frontend workspace imports
  types/            # Shared health, role and safe profile contracts
  config/           # Base, Next.js, and Node TypeScript configurations
  eslint-config/    # Shared flat ESLint configurations
docs/
  architecture/
  database/
  design/
  decisions/
.github/workflows/
```

## Prerequisites

- Node.js 22.22.3 is the pinned application runtime in `.nvmrc` and `pnpm-workspace.yaml`. pnpm downloads this runtime automatically and uses it for workspace scripts, so the inspected system Node.js 22.12 can bootstrap installation without a global upgrade.
- pnpm **10.34.9**, pinned by `packageManager`. pnpm 11 requires a newer Node.js baseline and is not the package manager for this repository.
- Git.
- No database, Supabase project, or Stripe account is needed to run the scaffold.

Install the pinned package manager with `npm install --global pnpm@10.34.9`, or use `npm exec --yes --package=pnpm@10.34.9 -- pnpm <command>` without changing your global installation. All commands below assume the pinned pnpm is active. The initial installation needs access to the npm registry and nodejs.org for the managed runtime.

## Installation

```sh
pnpm install
```

Frontend environment files remain optional. The API requires a restricted PostgreSQL DATABASE_URL and verifies database identity, privileges and upstream TLS before listening. The health endpoint remains a per-request process liveness check. Prisma validation/generation and builds use the offline config and need no database URL or running database. To prepare local configuration in PowerShell:

```powershell
Copy-Item apps/storefront/.env.example apps/storefront/.env.local
Copy-Item apps/admin/.env.example apps/admin/.env.local
Copy-Item apps/api/.env.example apps/api/.env.local
```

Only copy files that do not already exist. The API requires SUPABASE_URL and a public SUPABASE_PUBLISHABLE_KEY (or legacy SUPABASE_ANON_KEY); Storage/Stripe placeholders may remain empty. The API reads `.env.local` before `.env` in `apps/api`; shell variables take precedence. Only `NEXT_PUBLIC_` variables belong in frontend environment files. Secret environment files are ignored by Git; examples are tracked.

For Supabase development, `DATABASE_URL` belongs in ignored `apps/api/.env.local`: sellio_runtime.<project-ref>, transaction pooler port 6543, database postgres, verify-full and the trusted CA path. CLI-only `DIRECT_URL` belongs in ignored `apps/api/.env.migrations.local`: postgres.<project-ref>, session pooler port 5432 and the existing strict CLI TLS settings. Copy its separate `.env.migrations.example` only if the private file does not exist. The default Prisma config delegates exclusively to the migration-only loader; missing or runtime-role credentials fail closed. Runtime files/processes must contain no migration credentials. See [connection setup](docs/database/SUPABASE_CONNECTIONS.md) and the [access-hardening runbook](docs/database/database-access-runbook.md) for private entry and deployment boundaries.

## Commands

Run commands from the repository root:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start all three development servers, building required shared packages first |
| `pnpm dev:storefront` | Start storefront and its workspace dependencies |
| `pnpm dev:admin` | Start admin and its workspace dependencies |
| `pnpm dev:api` | Start API and its workspace dependencies |
| `pnpm lint` | Lint application and shared code |
| `pnpm typecheck` | Generate Next.js route types and check TypeScript across the workspace |
| `pnpm build` | Build shared packages and all applications |
| `pnpm --filter @sellio/api db:validate` | Validate the 22-model Prisma schema without connecting |
| `pnpm --filter @sellio/api db:generate` | Generate the API's local Prisma Client |
| `pnpm --filter @sellio/api test:database` | Compile and run offline infrastructure tests; TCP is prohibited |
| `pnpm --filter @sellio/api test:auth` | Run generated-key JWT, Auth/Users HTTP, provisioning and authorization tests; no hosted records |
| `pnpm --filter @sellio/api test:security:isolated --run-isolated-security --postgres-bin=<path>` | Explicitly provision/test/remove an independent local PostgreSQL 17 cluster; see the [runbook](docs/database/database-access-runbook.md) |
| `pnpm --filter @sellio/storefront start` | Serve the built storefront |
| `pnpm --filter @sellio/admin start` | Serve the built admin |
| `pnpm --filter @sellio/api start` | Serve the built API |

Run `pnpm build` before production `start` commands. Stop development processes with Ctrl+C. The API compiles with TypeScript and restarts through Node's watch mode; frontend applications use Next.js hot reloading. If editing `packages/types`, rebuild it with `pnpm --filter @sellio/types build` to refresh generated declarations. `packages/ui` is transpiled directly by each frontend.

| Application | Local URL |
| --- | --- |
| Storefront | http://localhost:3000 |
| Admin | http://localhost:3001 |
| API health | http://localhost:4000/api/health |
| Swagger | http://localhost:4000/api/docs |
| OpenAPI JSON | http://localhost:4000/api/docs-json |

The health endpoint verifies the API process only. Swagger is enabled by default in development and disabled by default in production; `API_DOCS_ENABLED=true` explicitly enables it. `PORT` changes the API port; frontend ports are fixed in their scripts. Free the assigned ports before running all applications.

## Backend authentication and profiles

Use the same Supabase project's HTTPS Project URL and **public publishable key** from Dashboard > Connect / API Keys in ignored `apps/api/.env.local`. A legacy public anon key can be used instead. Do not configure a secret/service-role key for authentication. The active development key is owner-confirmed ES256; public JWKS discovery independently advertises ES256. No signing settings were changed.

Send the Supabase access token in `Authorization: Bearer <access-token>`. Refresh tokens, cookies, API keys and client-supplied roles are not authentication substitutes. ES256/RS256 signatures use pinned `jose` 6.3.1 and the fixed project JWKS with bounded caching/refresh. Legacy HS256 signatures are verified by Supabase Auth rather than importing its shared secret. Every accepted token also requires a successful current-user Auth lookup, matching subject, issuer/audience/expiry/session claims and an email-backed, non-anonymous user. Auth network failures return a sanitized 503; invalid credentials return 401. No token/claims logging or session persistence is introduced.

| Route | Behavior |
| --- | --- |
| `GET /api/auth/me` | Resolve/provision the authenticated customer profile and return its safe DTO |
| `GET /api/users/me` | Return the same current application profile |
| `PATCH /api/users/me` | Update only firstName/lastName: trimmed 1–100 Unicode characters, or null; unknown/protected fields return 400 |

Profiles are created on the first authenticated protected request, exclusively as CUSTOMER, using the existing unique auth_id constraint and conflict recovery. Existing staff roles are read from the database on every request, never from token/user metadata. Email is copied from the authoritative Auth user at creation; email-change synchronization is a separate future workflow. Safe responses contain local id, email, names, database role and ISO timestamps; no auth_id, tokens or provider metadata. Protected routes require explicit Roles metadata; Public is an explicit opt-out. Health remains public; Swagger documents Bearer authentication and the three endpoints. Ownership always comes from the authenticated context, not a body/query user ID.

The schema has no local user status/deletion fields, so none are invented. Current Auth lookup failures, reported bans/deletion/anonymous state are rejected; session/sign-out revocation semantics still follow Supabase, with no new immediate-revocation guarantee. No public role assignment or administrator bootstrap endpoint exists. Names are the only self-service editable fields. Rate limiting, staff bootstrap, email-change flows, frontend sign-in UI and production session policies remain separate work.

Verification: 12 Auth/Users tests use real generated signing keys, a synthetic Auth server boundary and an in-memory Prisma-compatible repository, including simultaneous unique-conflict recovery. They do not claim real PostgreSQL write integration. The 23 existing database/security tests remain separate. Actual hosted NestJS startup/health/Swagger/401 behavior and restricted database security/count checks passed read-only. No real Auth test user or persistent hosted profile was created, so signed-in hosted end-to-end provisioning has **not** been tested.

To perform that remaining hosted check, first separately authorize the Auth test identity and persistent application profile. Then privately create/confirm and sign in to a test Auth user using an approved client; enter its access token in local Swagger's Authorize dialog, call both GET routes and PATCH names, and confirm the same local id/CUSTOMER role and protected-field rejection. Clear the authorization afterward. Do not send passwords/tokens to Codex or place them in terminal arguments; account/profile cleanup requires its own approved procedure and must preserve history.

## Architecture and next steps

The frontends may share UI and contracts but do not depend on one another. Backend modules own business logic and privileged integrations. See [architecture](docs/architecture/README.md), [database](docs/database/README.md), [design](docs/design/README.md), and [initial decisions](docs/decisions/0001-monorepo-foundation.md).

The 22-model Prisma foundation, runtime cutover and backend Auth/Users modules are in place. See [the database record](docs/database/runtime-password-provisioning.md) and [the Prisma foundation](docs/database/PRISMA_FOUNDATION.md) for persistence details. Commerce services, frontend authentication, Storage and Stripe remain future work. CI runs offline infrastructure and isolated Auth HTTP tests; it does not migrate a database or contact the hosted Auth project. No commits, branches or remote deployment are created automatically.

Tooling notes: ESLint 9 is pinned for compatibility with the React lint plugin used by Next.js; npm marks this major as deprecated. pnpm may report the deliberately skipped `@scarf/scarf` install script, an optional telemetry script pulled in by Swagger. Neither warning prevents installation or verification.
