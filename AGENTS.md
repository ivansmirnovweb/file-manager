# Agent instructions — File Manager

## Project context

- Local-first educational file manager built with Nuxt 4, Vue 3, TypeScript, Nuxt UI, Nitro, PostgreSQL, Drizzle ORM, Zod, `nuxt-auth-utils` and Argon2id.
- Package manager: pnpm. The CI workflow uses Node.js 24.
- See [SPEC.md](SPEC.md) for the original assignment requirements and [README.md](README.md) for the project's implementation, setup and operation. Verify current behavior against the source code.
- Keep task lists, feature status and work-in-progress notes in their dedicated locations.

## Module architecture

Use the existing Auth and Drives modules as references for new domains. Prefer cohesive domain modules over mixing unrelated code.

Frontend:

- `app/modules/<domain>/api/index.ts` — named HTTP request functions.
- `app/modules/<domain>/components/` — domain Vue components and forms.
- `app/modules/<domain>/pages/` — domain page implementations.
- `app/modules/<domain>/composables/` — domain composables.
- `app/lib/helpers/<helper>/index.ts` — shared frontend helpers.
- `app/pages/` — file-system routing and thin wrappers importing module pages. Follow the existing `(auth)` route group convention.
- `app/layouts/` — shared page shells.
- `app/middleware/` — UX navigation guards; not a security boundary.
- `app/lib/api/index.ts` — shared `$fetch` HTTP client. Keep domain requests in their domain API module.

Backend:

- `server/api/<domain>/*.get.ts`, `*.post.ts`, etc. — thin Nitro HTTP adapters: validate input, invoke services, manage session, translate domain errors into appropriate HTTP responses.
- `server/modules/<domain>/<domain>.service.ts` — business logic; must not depend on H3 events, HTTP response objects or Vue.
- `server/modules/<domain>/<domain>.repository.ts` — Drizzle database access. Do not embed SQL or direct DB queries in Vue components or API handlers.
- `server/modules/<domain>/helpers/<helper>/index.ts` — domain-specific helpers, following the existing Auth and Drives conventions when warranted.
- `server/modules/<domain>/<domain>.storage.ts` — filesystem operations. Keep them out of HTTP handlers and repositories.
- `server/database/schema.ts` — source of truth for Drizzle table definitions; `server/database/index.ts` — DB client.
- `shared/schemas/` — Zod schemas and inferred types needed on both client and server.
- `shared/types/` — shared type declarations.

Do not invent additional layers, abstractions, barrels or folders for a single trivial use. Follow existing naming and structure; explain any proposed architectural deviation before introducing it.

## TypeScript and Vue code style

- Use TypeScript, `<script setup lang="ts">` and Composition API in Vue components.
- Use double quotes, semicolons, two-space indentation and the repository's ESLint/Prettier configuration.
- Prefer named exports and arrow functions for new application logic. Default-export Nitro route handlers.
- Prefer early returns and short, explicit control flow. Avoid unnecessary nesting and broad `try/catch` blocks.
- Type component state explicitly where it improves clarity.
- Prefer `undefined` over `null` for absent optional application state; respect library API types where they require `null`.
- Use `z.infer<typeof schema>`, Drizzle `$inferInsert` / `$inferSelect`, and `Pick` rather than repeating existing data shapes.
- Avoid `any`, unsafe casts, non-null assertions and duplicate schemas. Use `import type` for type-only imports.
- Imports: `@/` for app code, `#shared/` for shared contracts, relative imports for nearby files in a domain module. Follow existing import ordering.
- Keep UI copy in Russian. Keep API identifiers, filenames and code symbols in English.
- Use Nuxt UI and Tailwind conventions already in the project rather than introducing another UI library.

## Frontend data flow

- Use the existing `httpClient` / `$fetch` in domain API functions for user-triggered mutations.
- Prefer `useFetch` or `useAsyncData` for SSR-aware page data loading; ensure user cookies are forwarded for authenticated server-side requests.
- Use `useDrives` for shared drive data and refresh its query after drive mutations.
- Use shared Zod schemas with `UForm`; never rely only on client-side validation.
- After changing authentication, synchronize `useUserSession()` and navigate appropriately.
- Preserve loading/disabled/error states for actions; show user-friendly errors without exposing internal exceptions.

## Backend and security invariants

- Validate every untrusted request server-side; normalize email before lookup or insert. Keep passwords out of responses, sessions and logs.
- Use Argon2id hashing and verification; never compare plaintext or independently generated password hashes.
- Return the same public authentication failure for unknown accounts and incorrect passwords. Do not leak account existence via distinguishable server errors; avoid obvious timing differences.
- Handle PostgreSQL uniqueness errors through the database constraint and map domain errors to appropriate HTTP statuses.
- Use `requireUserSession(event)` in protected API routes and enforce drive and file ownership server-side.
- Use `nuxt-auth-utils` for cookie session management; store only minimal user data (`id`, `email`) in the session.
- Account for CSRF protection in state-changing endpoints.
- Confine filesystem operations to application-managed virtual disks. Enforce user isolation and quotas from committed PostgreSQL metadata. Use IDs in physical storage paths. Reject path traversal and unsafe symlinks, guard against TOCTOU races, and validate ZIP paths and extraction limits and parse XML safely.
- Serialize filesystem mutations with the per-drive queue shared by file operations and drive deletion. Preserve content when the database commit outcome is uncertain. Never automatically delete unrecognized leftover content. Follow the single-process and directory-permission requirements in the README.
- Use Drizzle parameterized queries. Do not interpolate untrusted input into raw SQL.
- Do not expose secrets or put test secrets into production configuration.

## Database and migrations

- Edit `server/database/schema.ts` first, then generate migrations with `pnpm db:generate` and inspect generated SQL before applying `pnpm db:migrate`.
- Do not silently edit or discard previously applied migration history, and do not manually change tables through Studio in place of migrations.
- Preserve existing data unless a destructive migration is explicitly approved.

## Verification and agent behavior

- Run the relevant checks after changes. See the README for commands.
- Keep changes scoped; avoid unrelated refactoring, placeholder/mock implementations, new dependencies without justification, or generated code that duplicates framework functionality.
- Review existing code before changing it. For code review, prioritize correctness, authorization, security, migration consistency and test coverage, and report findings with file paths.
- Do not claim a feature or verification is complete unless its implementation/tests support that claim.
- Explain non-obvious backend and security decisions briefly, since the repository is also a learning project.
- Do not merge PRs or make unrelated commits unless the user explicitly asks.
