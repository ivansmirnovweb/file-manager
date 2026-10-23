# syntax=docker/dockerfile:1
ARG BUILD_SOURCE=build

FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
ENV HUSKY=0
RUN npm install --global pnpm@12.3.4
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=file-manager-pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --store-dir=/pnpm/store

FROM dependencies AS build
COPY . .
RUN export NUXT_SESSION_PASSWORD="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")" \
    DATABASE_URL=postgresql://localhost/file_manager && \
    pnpm exec nuxt prepare && pnpm build

FROM dependencies AS migrations
COPY drizzle.config.ts env.ts ./
COPY server/database/schema.ts ./server/database/schema.ts
COPY drizzle ./drizzle
USER node
CMD ["node", "node_modules/drizzle-kit/bin.cjs", "migrate"]

FROM scratch AS artifact
COPY .output /app/.output

FROM ${BUILD_SOURCE} AS app-output

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 FILE_STORAGE_ROOT=/app/storage
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/storage \
    && chown node:node /app/storage
COPY --from=app-output --chown=node:node /app/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=5s --start-period=20s --retries=12 \
    CMD curl --fail --silent --show-error --max-time 3 http://127.0.0.1:3000/api/health || exit 1
CMD ["node", ".output/server/index.mjs"]
