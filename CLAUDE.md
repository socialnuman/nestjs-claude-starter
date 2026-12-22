# CLAUDE.md

NestJS interview starter. Keep it simple: every file must be explainable in one sentence.

## Stack (pinned: these override any skill or plugin defaults)
- NestJS 12 + TypeScript (strict), Express platform, npm
- PostgreSQL via TypeORM (`@nestjs/typeorm`), `synchronize: false`, schema changes only via migrations
- MongoDB via Mongoose (`@nestjs/mongoose`), see `.claude/skills/nestjs-mongoose`
- Redis via `ioredis`: one global client from `src/redis/redis.module.ts`, inject with `@Inject(REDIS) private readonly redis: Redis`
- DTO validation: class-validator + class-transformer (NOT Zod)
- Tests: Jest + Supertest (NOT Vitest)
- ORM: TypeORM for SQL (NOT Drizzle/Prisma), even if the official nestjs skills suggest otherwise
- Config: `@nestjs/config` with env validation in `src/config/env.validation.ts`
- Docs: `@nestjs/swagger` at `/docs`; health: `@nestjs/terminus` at `/health`

## ESM (Nest 12 is ESM-only)
- Relative imports end in `.js` (`import { X } from './x.js'`); use `import.meta.dirname`, not `__dirname`.
- In tests import `jest` from `@jest/globals`; mock via DI providers, not `jest.mock()`.
- E2E tests run the compiled app as a child process (`test/app.e2e-spec.ts`): Jest can't load AppModule in-process
  because `@nestjs/throttler` is CommonJS. Unit tests that don't import throttler work in-process as usual.

## Layout
- `src/<feature>/` = `<feature>.module.ts`, `.controller.ts`, `.service.ts`, `dto/`, `entities/` or `schemas/`, `*.spec.ts`
- `src/common/` = cross-cutting code (filters, guards, decorators, pipes)
- `src/database/migrations/` = TypeORM migrations; `src/database/data-source.ts` = CLI data source

## Conventions
- Controllers are thin: parse input, call a service, return. No business logic or repository calls in controllers.
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` is set in `main.ts`.
- Every DTO field has class-validator decorators and `@ApiProperty`.
- Throw Nest HTTP exceptions (`NotFoundException`, `ConflictException`...) from services; the global filter shapes the body.
- Error body: `{ statusCode, error, message, path, timestamp }`.
- Auth: the global `JwtAuthGuard` protects every route; mark open routes with `@Public()`, get the caller with `@CurrentUser() user: AuthUser`.
- Never return password hashes (`select: false` on the column); same 401 message for unknown email and wrong password.
- Multi-step writes that must be atomic use a TypeORM transaction (`dataSource.transaction`).
- Paginate list endpoints (`page`, `limit`, max 100).
- Redis keys: prefix with the feature (`users:42`), always set a TTL on cache keys (`set(k, v, 'EX', 60)`), store JSON strings.
- Never hardcode secrets. New env vars go in `env.validation.ts`, `.env.example` and `.env.docker.example`.
- Every feature ships a Jest unit test for its service (mock repositories/models).

## Workflow
1. Plan first: state the files you will touch and why, then wait for a go-ahead on anything non-trivial.
2. Small diffs, one concern at a time.
3. After DB entity changes: `npm run migration:generate -- src/database/migrations/<Name>` then `npm run migration:run`.
4. Before saying "done": `npm run build && npm run lint && npm test` (and `npm run test:e2e` if DBs are up).
5. Use the `test-writer` subagent to write/run tests and the `code-reviewer` subagent to review the diff.
6. Explain trade-offs briefly when choosing an approach.

## Task workflow (feature by feature)
Models: the main session (Opus) plans and writes the code; the `test-writer` and `code-reviewer`
subagents run on Sonnet. Run the subagents automatically, without being asked, at the steps below.

1. **Requirements**: read the task, list unclear points and edge cases as questions, and state assumptions.
2. **Plan** (plan mode): split the work into small features, in build order. For each, name the files,
   entities/migrations and endpoints. Wait for approval and apply the user's suggestions.
3. **Per feature**, on one branch (`feat/<task>`), announcing each step in one line so progress is visible:
   - "Building <feature>": write the code (module, DTOs, entity/schema, service, thin controller).
   - "Writing tests for <feature>": run the `test-writer` subagent.
   - "Reviewing <feature>": run the `code-reviewer` subagent on the diff; fix real findings, say which you skipped and why.
   - "Verified": `npm run build && npm run lint && npm test` pass, then commit (`feat(<feature>): ...`).
4. **Wrap up**: full check (plus `npm run test:e2e` if DBs are up), push, open one PR listing what is done,
   what is not, and what to add next.

## Keep it simple
- Build the simplest version that meets the requirements with the conventions above; nothing speculative.
- Complex tasks: add only the pieces the task needs (a transaction, an index, a Redis cache with TTL,
  a guard), each explained in one sentence.
- NestJS microservices (only if the task asks): use `@nestjs/microservices` with the transport the task names
  (TCP by default, Redis if pub/sub is needed), `@MessagePattern` for request/response and `@EventPattern`
  for events, shared DTOs validated like HTTP ones. Keep one module per service and no extra layers.

## Don't
- Don't over-engineer: no CQRS, event buses, generic repositories, or extra layers unless asked.
- Don't add dependencies without saying why.
- Don't enable `synchronize: true`, disable validation, or weaken the guard to make something work.

## Commands
- `npm run start:dev` | `npm run build` | `npm run lint`
- `npm test` | `npm run test:e2e` | `npm run test:cov`
- `npm run migration:generate -- src/database/migrations/Name` | `npm run migration:run` | `npm run migration:revert`
