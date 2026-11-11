# Feature: user creation module

Objective: implement the standalone `user` module with a public `POST /users` endpoint that creates an `AppUser` plus its `LOCAL` `AuthProvider` atomically.
Branch: `Crear_Usuario`. Delivery: single PR (ask-on-risk default). Test runner: `pnpm test` (Vitest).

## Specs

- **S1** — Endpoint: `POST /users`, public (no guards), returns `201 Created`.
- **S2** — Input fields: `email` (required), `firstName` (required), `lastName` (required), `phone` (optional), `password` (required). Names must match the Prisma model fields.
- **S3** — Validation: valid email format; required fields reject empty or whitespace-only values; optional phone; unknown properties rejected by the global validation policy.
- **S4** — Email normalization before uniqueness check and persistence: trim and lowercase. Example: `Usuario@Correo.COM` -> `usuario@correo.com`.
- **S5** — Uniqueness covers every existing user, including rows with `deleted_at` not null. A duplicate returns `409 Conflict`, both from the pre-check and from a PostgreSQL unique-constraint violation.
- **S6** — Password policy: minimum 8 characters, at least one uppercase letter, at least one lowercase letter, at least four digits. Validated before persistence, in a separate reusable component.
- **S7** — Hashing with bcrypt, 10 salt rounds. Never store plaintext, never return the hash, never log passwords or hashes.
- **S8** — Persistence through Repository Pattern: `user.repository.ts` contract + `prisma-user.repository.ts` using `PrismaService`. The business service must not use Prisma directly.
- **S9** — Creation is atomic: `AppUser` + `AuthProvider` with provider `LOCAL` inside one Prisma transaction. Persistence selects only public fields.
- **S10** — Success response contains only: `id`, `email`, `firstName`, `lastName`, `phone`, `createdAt`. Errors: `400`, `409`, `500` following Nest conventions (no parallel error system).
- **S11** — Swagger documents `POST /users`: `@ApiTags`, `@ApiOperation`, `@ApiBody`, `@ApiCreatedResponse`, `@ApiBadRequestResponse`, `@ApiConflictResponse`, `@ApiInternalServerErrorResponse`, request/response examples, field constraints.
- **S12** — Postman collection at `docs/postman/users.postman_collection.json` with `baseUrl = http://localhost:3000` and the 11 required scenarios plus assertions.
- **S13** — Unit tests with Vitest: password rules (8 cases), successful creation, duplicate email, repository failure, persistence failure, hashing usage, no sensitive data in the response. No e2e tests.
- **S14** — Do not modify `prisma/schema.prisma`, do not run migrations or `db push`, do not touch the database.

## Tasks

- T1 — repository contract + Prisma implementation + module registration (S8, S9, S5). Route: inline. Status: done in `d7e49cf`.
- T2 — DTO + password validator service (S2, S3, S6). Route: inline. Status: done in `d7e49cf`.
- T3 — user service + controller + Swagger + app bootstrap (S1, S4, S5, S7, S10, S11). Route: inline. Status: done in `d7e49cf`.
- T4 — unit tests (S13). Route: inline. Status: done in `d7e49cf`; `pnpm test` 29 passed.
- T5 — Postman collection (S12). Route: inline. Status: done in `d7e49cf`.
- T6 — final validation: build, lint, test (S14). Route: inline. Status: done; `pnpm build` OK, `pnpm lint` OK with no warnings, `pnpm test` 29 passed, Prettier clean on new files.

## Log

- L1 (2026-11-11) — User request: implement the standalone `user` module for user creation only, following the existing `auth` module architecture, Repository Pattern, atomic Prisma transaction, bcrypt hashing, Swagger docs, Postman collection and Vitest unit tests, without modifying the Prisma schema or the database.
- L2 (2026-11-11) — Exploration findings: `auth` module is an empty skeleton (no DTO/service logic), `PrismaModule` is `@Global` and exports `PrismaService`, no global `ValidationPipe` and no Swagger bootstrap exist, and `class-validator`, `class-transformer`, `@nestjs/swagger` and `bcrypt` were not installed. Installed them with pnpm; `bcrypt` native build enabled in `pnpm-workspace.yaml`.
- L3 (2026-11-11) — Baseline verification before changes: `pnpm build` OK, `pnpm lint` OK, `pnpm test` fails with "No test files found" (pre-existing, no unit specs exist).
- L4 (2026-11-11) — Implementation decisions: added a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) and the Swagger bootstrap in `src/main.ts` because neither existed and both are required for DTO validation and Swagger delivery. `AuthProviderProvider.LOCAL` is hardcoded in the Prisma adapter so the domain contract stays free of Prisma types. The atomic creation uses one nested write inside an explicit `$transaction`, satisfying both the transaction requirement and the single relational query. Prisma P2002 violations are translated to `DuplicateEmailError` in the adapter so the service never imports Prisma. Verified Swagger output with a temporary spec (POST /users with tags and 201/400/409/500 responses), then removed it.
- L5 (2026-11-11) — Final validation after Prettier: `pnpm build` OK, `pnpm lint` OK with no warnings, `pnpm test` 29 passed across 3 files. `prisma/schema.prisma` untouched and no migration or database command was executed.
