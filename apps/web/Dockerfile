# syntax=docker/dockerfile:1.7
# Imagem do Fronteira GPS (web + API). Contexto de build: raiz do monorepo.
#   docker build -f apps/web/Dockerfile -t fronteira-web .
#   docker build -f apps/web/Dockerfile --target tools -t fronteira-tools .

ARG NODE_VERSION=22-bookworm-slim

FROM node:${NODE_VERSION} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# ---- dependências (camada cacheável) ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/core/package.json packages/core/package.json
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ---- código-fonte completo ----
FROM deps AS source
COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/web apps/web

# ---- ferramentas: migrações, seed, importação OSM (usa tsx) ----
FROM source AS tools
WORKDIR /app/apps/web
CMD ["pnpm", "db:migrate"]

# ---- build do Next.js (standalone) ----
FROM source AS build
ARG NEXT_PUBLIC_MAP_STYLE_LIGHT
ARG NEXT_PUBLIC_MAP_STYLE_DARK
ENV NEXT_PUBLIC_MAP_STYLE_LIGHT=${NEXT_PUBLIC_MAP_STYLE_LIGHT} \
    NEXT_PUBLIC_MAP_STYLE_DARK=${NEXT_PUBLIC_MAP_STYLE_DARK}
RUN mkdir -p apps/web/public && pnpm --filter @fronteira/web build

# ---- runtime mínimo ----
FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN groupadd --system --gid 1001 app && useradd --system --uid 1001 --gid app app
COPY --from=build --chown=app:app /app/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=app:app /app/apps/web/public ./apps/web/public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
# O standalone de monorepo coloca o server em apps/web/; sem raiz de workspace detectada, fica na raiz.
CMD ["sh", "-c", "if [ -f apps/web/server.js ]; then cd apps/web && exec node server.js; else exec node server.js; fi"]
