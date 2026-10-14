# File Manager

Основа безопасного файлового менеджера на Nuxt 4. Файлы будут храниться в файловой системе, а PostgreSQL содержит только метаданные, пользователей и аудит операций.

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

Откройте `http://localhost:3000`. Значение `NUXT_SESSION_PASSWORD` в `.env` необходимо заменить на случайный секрет длиной не менее 32 символов до запуска вне локальной разработки. `FILE_STORAGE_ROOT` задаёт единственный разрешённый корень файлового хранилища.

Docker использует именованный volume `postgres_data`; команда `docker compose down` не удаляет данные. Не используйте `docker compose down -v`, если данные БД нужны.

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

## Структура

- `app/` — Nuxt-клиент и стили.
- `server/` — схема Drizzle, будущие серверные сервисы, валидация и безопасные утилиты.
- `drizzle/` — SQL-миграции.
- `tests/unit/` — Jest + ts-jest тесты серверного кода.
- `tests/e2e/` — Playwright smoke-тесты Chromium.

## Безопасность

Пути файлов принимаются только относительными. Перед будущими файловыми операциями они нормализуются относительно `FILE_STORAGE_ROOT`; существующие цели проверяются через `realpath`, поэтому символические ссылки, указывающие за пределы корня, отклоняются. Аудит использует `ON DELETE SET NULL` для ссылок, чтобы записи сохранялись после удаления файла или пользователя.

Полноценные маршруты аутентификации и файловые операции намеренно ещё не реализованы. Docker-образ приложения, CD и Semgrep также остаются следующими этапами.

## CI

GitHub Actions запускает `.github/workflows/ci.yml` для каждого pull request и push в `main`. На Node.js 24 и pnpm 12.3.4 выполняются установка зависимостей через `pnpm install --frozen-lockfile`, проверка форматирования, типов, ESLint, unit-тесты и production-сборка.

Переменные окружения для CI заданы в workflow тестовыми значениями; GitHub Secrets и запущенная PostgreSQL для этих проверок не требуются. E2E-тесты доступны отдельно через `pnpm test:e2e`.
