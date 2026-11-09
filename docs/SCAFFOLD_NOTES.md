# Scaffold Notes

Why each tool and convention was chosen.

---

## TypeScript strict mode (`tsconfig.json`)

`"strict": true` enables a bundle of checks — `strictNullChecks`, `noImplicitAny`, etc. — that catch whole classes of bugs before runtime. For a financial service this matters especially: the compiler will stop you from accidentally treating `undefined` as a valid amount. The two-file tsconfig split (`tsconfig.json` for IDE + `tsconfig.build.json` for the compiler output) lets tests benefit from type checking without polluting the compiled `dist/`.

## Express

The most familiar HTTP framework in the Node ecosystem. For a learning project it keeps routing and middleware visible and explicit rather than hidden in framework magic. The four-argument error handler (`err, req, res, next`) is an Express convention — leave it out and unhandled exceptions silently produce empty 500s.

## pg + connection pool (`src/db/pool.ts`)

The `pg` package is the battle-tested Postgres driver for Node. Using a `Pool` rather than a single `Client` means connections are reused across requests, which matters at any real concurrency. The `connectionTimeoutMillis` setting ensures the server fails fast if Postgres is unreachable rather than hanging indefinitely.

## Zod config module (`src/lib/config.ts`)

Validating environment variables with Zod at startup means a missing `DATABASE_URL` kills the process with a clear message rather than causing a cryptic failure deep in a request. `process.exit(1)` here is intentional: config errors are not recoverable.

## dotenv

`dotenv/config` is imported at the very top of `src/server.ts` so environment variables from `.env` are loaded before `src/lib/config.ts` reads `process.env`. In production, real secrets come from the runtime environment and the `.env` file is not present — `dotenv` silently does nothing in that case. The `.env` file itself is listed in `.gitignore` so secrets never reach version control.

## node-pg-migrate (`migrations/`)

A minimal, SQL-aware migration tool that tracks which migrations have run in a `pgmigrations` table. It deliberately avoids an ORM abstraction — migrations are plain JavaScript (or SQL) functions, which keeps you in full control of the DDL. The `db:up` / `db:down` / `db:create` npm scripts make the common operations muscle memory.

## `db:create` wrapper (`scripts/db-create.js`)

`node-pg-migrate create` defaults to Unix millisecond timestamps (e.g. `1794232863865_name.js`). Those sort numerically *before* date-format timestamps like `20261028000000_example.js`, causing node-pg-migrate to reject new migrations as "preceding an already-run migration". The wrapper generates `YYYYMMDDHHMMSS`-prefixed filenames instead, which always sort correctly after any previously run migration.

## Vitest

Fast, native TypeScript support (via esbuild, no separate `ts-jest` setup), and a Jest-compatible API so nothing you learn here is wasted. The vitest config loads dotenv before any test module imports `src/lib/config`, which reads `process.env` at module-load time.

## Two-database setup (docker-compose)

A separate `postgres_test` container on port 5433 means running tests never touches your development data. In CI, a single Postgres service container is enough because the test run is isolated anyway.

## `tests/helpers/reset-db.ts`

A `TRUNCATE ... RESTART IDENTITY CASCADE` between tests ensures each test starts from a known state. You'll add table names here as you write migrations. Keeping this helper separate means tests can import only what they need.

## supertest

Makes HTTP assertions against an Express app without starting a real TCP server. Tests import `app` (not `server.ts`), so no port is bound — tests can run in parallel without conflicts.

## ESLint + Prettier

ESLint catches logic errors and enforces TypeScript best practices; Prettier enforces consistent formatting without debate. Separating them (rather than using `eslint-plugin-prettier`) gives faster feedback loops — format on save, lint in CI.

## `.nvmrc`

Pins the Node.js major version so every contributor and CI runner uses the same runtime. Run `nvm use` once in the project root.

## GitHub Actions (`ci.yml`)

Runs lint → build → test in that order so a formatting error fails fast before a slow build. The `postgres` service container mirrors the docker-compose setup so CI is a faithful replica of local development.
