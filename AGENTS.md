# Agent instructions — File Manager

## Project context

- Local-first educational file manager built with Nuxt 4, Vue 3, TypeScript, Nuxt UI, Nitro, PostgreSQL, Drizzle ORM, Zod, `nuxt-auth-utils` and Argon2id.
- Package manager: pnpm. The CI workflow uses Node.js 24.
- Users must be authenticated and may access only their own drives and files. File operations must be restricted to an application-managed storage root and virtual disks; never expose arbitrary OS disks.
- Implement only functionality requested for the current task. Auth, workspace shell, drive management and the Files module exist. Files supports directory browsing, TXT/JSON/XML creation and viewing, uploads/downloads, deletion and ZIP creation/extraction, with PostgreSQL audit. Renaming, moving, copying, search and an audit interface are not implemented. Credential rate limiting and broader Auth security work remain separate.
- Drives have a default capacity of 100 MiB and names unique per owner. Files enforces capacity using committed PostgreSQL metadata; the drive details page shows this same usage. Files/ZIP are limited to 10 MiB, text creation and viewing to 1 MiB. Storage assumes one application process and directories writable only by the application; see README for limits and failure recovery.
- Treat existing source code and current requirements as the source of truth. Do not present planned features as already implemented.

## Module architecture

Use the existing Auth and Drives modules as references for new domains. Prefer cohesive domain modules over mixing unrelated code.

Frontend:

- `app/modules/<domain>/api/index.ts` — named HTTP request functions.
- `app/modules/<domain>/components/` — domain Vue components and forms.
- `app/modules/<domain>/pages/` — domain page implementations.
- `app/modules/<domain>/composables/` — domain composables, such as `useDrives` for shared SSR-aware drive loading.
- `app/lib/helpers/<helper>/index.ts` — shared frontend helpers, currently `formatBytes`.
- `app/modules/drives/index.ts` — existing public component exports used by the workspace sidebar; avoid adding redundant barrels.
- `app/pages/` — file-system routing and thin wrappers importing module pages. Follow the existing `(auth)` route group convention.
- `app/layouts/` — shared page shells, currently `auth.vue` and `workspace.vue`.
- `app/middleware/` — UX navigation guards; not a security boundary.
- `app/lib/api/index.ts` — shared `$fetch` HTTP client. Keep domain requests in their domain API module.

Backend:

- `server/api/<domain>/*.get.ts`, `*.post.ts`, etc. — thin Nitro HTTP adapters: validate input, invoke services, manage session, translate domain errors into appropriate HTTP responses.
- `server/modules/<domain>/<domain>.service.ts` — business logic; must not depend on H3 events, HTTP response objects or Vue.
- `server/modules/<domain>/<domain>.repository.ts` — Drizzle database access. Do not embed SQL or direct DB queries in Vue components or API handlers.
- `server/modules/<domain>/helpers/<helper>/index.ts` — domain-specific helpers, following the existing Auth and Drives conventions when warranted.
- `server/modules/drives/drives.storage.ts` — safe drive directory access and deletion cleanup; `server/modules/files/files.storage.ts` — immutable UUID content and bounded staging. Keep filesystem operations out of HTTP handlers and repositories.
- `server/database/schema.ts` — source of truth for Drizzle table definitions; `server/database/index.ts` — DB client.
- `shared/schemas/` — Zod schemas and inferred types needed on both client and server.
- `shared/types/` — shared declarations such as the `#auth-utils` session user augmentation.

Do not invent additional layers, abstractions, barrels or folders for a single trivial use. Follow existing naming and structure; explain any proposed architectural deviation before introducing it.

## TypeScript and Vue code style

- Use TypeScript, `<script setup lang="ts">` and Composition API in Vue components.
- Use double quotes, semicolons, two-space indentation and the repository's ESLint/Prettier configuration.
- Prefer named exports and arrow functions for new application logic (`export const signInUser = async (...) => { ... }`). Nitro route handlers must be default-exported as required by Nuxt.
- Prefer early returns and short, explicit control flow. Avoid unnecessary nesting and broad `try/catch` blocks.
- Type component state explicitly where it improves clarity: `ref<boolean>(false)`, `ref<string | undefined>(undefined)`, `reactive<SignUpFormInput>(...)`.
- Prefer `undefined` over `null` for absent optional application state; respect library API types where they require `null`.
- Use `z.infer<typeof schema>`, Drizzle `$inferInsert` / `$inferSelect`, and `Pick` rather than repeating existing data shapes.
- Avoid `any`, unsafe casts, non-null assertions and duplicate schemas. Use `import type` for type-only imports.
- Imports: `@/` for app code, `#shared/` for shared contracts, relative imports for nearby files in a domain module. Follow existing import ordering.
- Keep UI copy in Russian, as in the current Auth module. Keep API identifiers, filenames and code symbols in English.
- Use Nuxt UI and Tailwind conventions already in the project rather than introducing another UI library.

## Frontend data flow

- Use the existing `httpClient` / `$fetch` for user-triggered mutations such as sign-in, sign-up, upload and delete.
- Prefer `useFetch` or `useAsyncData` for SSR-aware page data loading; ensure user cookies are forwarded for authenticated server-side requests.
- Keep mutations in module API functions instead of inline inside form components. Domain composables may own SSR-aware reads, as `useDrives` does with `/api/drives`, the shared `DRIVES_QUERY_KEY` and `dedupe: "defer"`; creation/deletion refresh this data with `refreshNuxtData`.
- Use shared Zod schemas with `UForm`; never rely only on client-side validation.
- After changing authentication, synchronize `useUserSession()` and navigate appropriately.
- Preserve loading/disabled/error states for actions; show user-friendly errors without exposing internal exceptions.

## Backend and security invariants

- Validate every untrusted request server-side; normalize email before lookup or insert. Keep passwords out of responses, sessions and logs.
- Use Argon2id hashing and verification; never compare plaintext or independently generated password hashes.
- Return the same public authentication failure for unknown accounts and incorrect passwords. Do not leak account existence via distinguishable server errors; avoid obvious timing differences.
- Handle PostgreSQL uniqueness errors through the database constraint and map domain errors to appropriate HTTP statuses.
- Use `requireUserSession(event)` in protected API routes and enforce resource ownership server-side. Client middleware alone is not authorization.
- Use `nuxt-auth-utils` for cookie session management; store only minimal user data (`id`, `email`) in the session.
- For state-changing endpoints, account for CSRF protection. Introduce rate limiting for credential endpoints before treating Auth as security-complete.
- For file-system features: enforce root confinement, user isolation and quotas; reject path traversal, unsafe symlinks and TOCTOU-prone patterns; securely validate ZIP extraction limits and paths, XML parsing, and concurrent modifications. Never trust filenames or archive metadata.
- Current drive storage uses `FILE_STORAGE_ROOT/users/<ownerId>/<driveId>` (default root: `./storage`), with IDs rather than display names in paths. Drive deletion commits metadata and audit first, then stages the directory under `.trash/<ownerId>` for removal. Ambiguous database outcomes preserve content. Files uses a local per-drive queue shared with drive deletion; do not deploy multiple application processes against this storage. Trash is not a user-facing recycle bin, and unknown leftover content must not be automatically deleted.
- Use Drizzle parameterized queries. Do not interpolate untrusted input into raw SQL.
- Do not expose secrets or put test secrets into production configuration.

## Database and migrations

- Edit `server/database/schema.ts` first, then generate migrations with `pnpm db:generate` and inspect generated SQL before applying `pnpm db:migrate`.
- Do not silently edit or discard previously applied migration history, and do not manually change tables through Studio in place of migrations.
- Preserve existing data unless a destructive migration is explicitly approved.

## Verification and agent behavior

- Run relevant checks after changes: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`;
- Keep changes scoped; avoid unrelated refactoring, placeholder/mock implementations, new dependencies without justification, or generated code that duplicates framework functionality.
- Review existing code before changing it. For code review, prioritize correctness, authorization, security, migration consistency and test coverage, and report findings with file paths.
- Do not claim a feature or verification is complete unless its implementation/tests support that claim.
- Explain non-obvious backend and security decisions briefly, since the repository is also a learning project.
- Do not merge PRs or make unrelated commits unless the user explicitly asks.
