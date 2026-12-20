# NestJS interview starter

Minimal NestJS 12 API with PostgreSQL (TypeORM) and MongoDB (Mongoose), set up for coding with Claude Code.

**What's in it**
- `products` (PostgreSQL/TypeORM): `POST /products`, `GET /products?page=&limit=`, `GET /products/:id`
- `audit-logs` (MongoDB/Mongoose): written when a product is created; `GET /audit-logs`, `GET /audit-logs/:id`
- `GET /health` (public): pings both databases via `@nestjs/terminus`
- Swagger UI at `/docs` (click **Authorize** and paste your API key)
- Global: env validation, `ValidationPipe` (whitelist + forbidNonWhitelisted + transform), exception filter
  (`{ statusCode, error, message, path, timestamp }`), API-key guard (`x-api-key`, opt out with `@Public()`),
  helmet, rate limiting (100 req/min), graceful shutdown hooks
- Jest unit tests (services + guard) and one e2e test (Supertest against the compiled app and real databases)

Requires Node.js 22+.

## Option A: native (local PostgreSQL + MongoDB)

Uses PostgreSQL on `localhost:5432` and MongoDB on `localhost:27017`.

```powershell
npm install
Copy-Item .env.example .env   # then edit .env: DB_USER, DB_PASSWORD, API_KEY
```

Create the database once (enter your postgres password when asked):

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h localhost -U postgres -c "CREATE DATABASE nestjs_ai"
```

```powershell
npm run migration:run
npm run start:dev
```

Open http://localhost:8000/health and http://localhost:8000/docs.

Port 8000 taken? Override it for one run (a process env var beats `.env`):

```powershell
$env:PORT = 8100; npm run start:dev
```

## Option B: docker compose (backup)

Databases run in containers on host ports **5433** (Postgres) and **27018** (Mongo), so they don't clash with
local installs on 5432/27017.

```powershell
Copy-Item .env.docker.example .env.docker   # set DB_PASSWORD and API_KEY
docker compose --env-file .env.docker up -d
```

Then either run the app on your machine against the containers:

```powershell
Copy-Item .env.docker .env
npm run migration:run
npm run start:dev
```

or run the app in a container too (multi-stage `Dockerfile`, runs migrations on start, served on host port **8001** so it can run next to a native app on 8000):

```powershell
docker compose --env-file .env.docker --profile app up -d --build
```

Stop with `docker compose --env-file .env.docker --profile app down` (add `-v` to delete the data volumes).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run start:dev` | Start in watch mode |
| `npm run build` | Compile to `dist/` |
| `npm run lint` | oxlint (type-aware) |
| `npm test` | Jest unit tests |
| `npm run test:e2e` | Build, then Jest e2e test (needs DBs from `.env`, migrated) |
| `npm run test:cov` | Unit tests with coverage |
| `npm run migration:generate -- src/database/migrations/AddX` | Build, then diff entities vs DB into a new migration |
| `npm run migration:run` | Build, then apply pending migrations |
| `npm run migration:revert` | Build, then undo the last migration |

TypeORM runs with `synchronize: false`: every schema change is a migration. The migration CLI uses
`src/database/data-source.ts` (compiled to `dist/`), which reads `.env`.

## Project layout

```
src/
  main.ts                 bootstrap (port from config)
  app.setup.ts            helmet, ValidationPipe, exception filter, shutdown hooks, Swagger (shared with e2e)
  app.module.ts           config, TypeORM, Mongoose, throttler, global guards
  config/env.validation.ts  env schema (class-validator); app won't start with bad env
  common/                 @Public() decorator, ApiKeyGuard, AllExceptionsFilter, pagination DTO
  database/               CLI data source + migrations
  products/               Postgres feature (entity, DTO, service, controller, unit test)
  audit-logs/             Mongo feature (schema, service, controller, unit test)
  health/                 /health with terminus
test/app.e2e-spec.ts      e2e test against real DBs
```

Notes on choices:
- Nest 12 packages are ESM-only, so the project is ESM: relative imports end in `.js`, and Jest runs in ESM
  mode (`--experimental-vm-modules`, `ts-jest` with `useESM`).
- The Nest 12 CLI scaffold defaults to Vitest and adds `@nestjs/observe` (hosted telemetry). This starter uses Jest
  (team standard) and leaves telemetry out.
- The e2e test starts `dist/main.js` as a child process and calls it over HTTP instead of using
  `Test.createTestingModule`: `@nestjs/throttler` 6.x is still CommonJS, and Jest can't load a CommonJS package that
  `require`s the ESM-only `@nestjs/common` (tried on Node 22 and 24). The black-box test also checks exactly what ships.
- Postgres and Mongo can't share a transaction, so the audit log write is best-effort and logged on failure.

## How I use Claude Code here

- **`CLAUDE.md`**: stack pins, conventions and workflow. The pins (class-validator, Jest, TypeORM) override the
  defaults of any skill.
- **Official NestJS skills plugin** ([nestjs/agent-skills](https://github.com/nestjs/agent-skills)):
  `.claude/settings.json` registers the marketplace and enables `nestjs@nestjs`, so Claude Code offers to install it
  when the project is trusted.
- **Custom skill** `.claude/skills/nestjs-mongoose`: Mongoose patterns the official skills don't cover
  (forRootAsync, schemas, `lean()`, ObjectId validation, duplicate key 11000 -> 409).
- **Subagents** (Sonnet, cheaper and fast): `test-writer` writes and runs Jest tests for changed code;
  `code-reviewer` is read-only and reviews the diff against a checklist (validation, errors, security,
  transactions, tests). Risky changes (auth, payments) also get an Opus review.
- **MongoDB MCP** (`.mcp.json`): official `mongodb-mcp-server`, `--readOnly`, so Claude can inspect collections
  and indexes. The connection string comes from your shell, never a file:

  ```powershell
  $env:MDB_MCP_CONNECTION_STRING = "mongodb://localhost:27017/nestjs_ai"
  ```

Typical loop: ask for a plan, approve it, let Claude implement in small diffs, run `test-writer`, run
`code-reviewer`, then `npm run build && npm run lint && npm test` before calling it done.
