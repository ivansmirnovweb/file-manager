# File Manager

## Требования

- Node.js 22 LTS и pnpm;
- Docker Desktop (для PostgreSQL 17);
- Chromium для Playwright: `pnpm exec playwright install chromium`.

## Первый запуск в PowerShell

```powershell
Copy-Item .env.example .env
pnpm install
docker compose up -d
pnpm db:migrate
pnpm dev
```

## Команды

```powershell
# Разработка и production
pnpm dev
pnpm build
pnpm preview

# Качество
pnpm typecheck
pnpm lint
pnpm format:check
pnpm format

# База данных
pnpm db:generate
pnpm db:migrate
pnpm db:studio

# Тесты
pnpm test
pnpm test:watch
pnpm test:coverage
pnpm test:e2e
pnpm test:e2e:ui
```
