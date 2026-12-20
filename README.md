# nestjs-claude-starter

Minimal NestJS 12 boilerplate with PostgreSQL (TypeORM), MongoDB (Mongoose) and Redis (ioredis), set up for coding with Claude Code.
Includes JWT auth (register, login, `me`); add your feature modules on top (see `CLAUDE.md` for the conventions).

**What's in it**
- PostgreSQL via TypeORM (`synchronize: false`, migrations only) and MongoDB via Mongoose, both connected from config
- Redis: one shared `ioredis` client from a global `RedisModule` (inject with `@Inject(REDIS)`), closed on shutdown
- `GET /health`: pings Postgres, Mongo and Redis via `@nestjs/terminus` (503 if any is down)
- JWT auth: `POST /auth/register`, `POST /auth/login` (5 req/min each), `GET /auth/me`. A global `JwtAuthGuard`
  protects every route; mark open ones with `@Public()`, read the caller with `@CurrentUser()`. Passwords are hashed
  with Node's built-in scrypt; access tokens are HS256 with a pinned algorithm (no refresh tokens or revocation yet,
  so keep `JWT_EXPIRES_IN` short). Register answers 409 for a taken email: a usual trade-off that does reveal which
  emails exist. Rate limits are in memory, per instance (use Redis storage for the throttler if you scale out).
- Swagger UI at `/docs` (click **Authorize** and paste the `accessToken` from login)
- Global: env validation, `ValidationPipe` (whitelist + forbidNonWhitelisted + transform), exception filter
  (`{ statusCode, error, message, path, timestamp }`), helmet, rate limiting (100 req/min), graceful shutdown hooks
- Jest unit tests (auth, users, guard, password hashing, exception filter, env, Redis health) and one e2e test (Supertest against the compiled app and real databases)

Requires Node.js 22+.

## Option A: native (local PostgreSQL + MongoDB + Redis)

Uses PostgreSQL on `localhost:5432`, MongoDB on `localhost:27017` and Redis on `localhost:6379`.
Redis has no official Windows build: run it in WSL (`sudo apt install redis-server`, then `redis-server --daemonize yes`);
WSL forwards `localhost:6379` to Windows.

```powershell
npm install
Copy-Item .env.example .env   # then edit .env: DB_USER, DB_PASSWORD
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

Databases run in containers on host ports **5433** (Postgres), **27018** (Mongo) and **6380** (Redis), so they
don't clash with local installs on 5432/27017/6379.

```powershell
Copy-Item .env.docker.example .env.docker   # set DB_PASSWORD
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
| `npm run test:e2e` | Build, then Jest e2e test (needs the DBs from `.env` running; real env vars override `.env`) |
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
  app.module.ts           config, TypeORM, Mongoose, Redis, throttler (global guard)
  config/env.validation.ts  env schema (class-validator); app won't start with bad env
  auth/                   register/login/me, JWT config, scrypt password hashing
  users/                  User entity (uuid id, unique email, hidden password hash) + UsersService
  common/                 JwtAuthGuard, @Public(), @CurrentUser(), AllExceptionsFilter, pagination DTO
  database/               CLI data source + migrations (empty until your first entity)
  health/                 /health with terminus (+ custom Redis PING indicator)
  redis/                  global RedisModule + REDIS injection token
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
- Postgres and Mongo can't share a transaction: when one request writes to both, make the second write best-effort
  (or use an outbox) and say so.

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
