# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
ARG NPM_REGISTRY=https://registry.npmjs.org
ARG APT_MIRROR=deb.debian.org
ARG PNPM_VERSION=12.4.2
ENV npm_config_registry=${NPM_REGISTRY}
RUN sed -i "s|http://deb.debian.org|http://${APT_MIRROR}|g" /etc/apt/sources.list.d/debian.sources \
  && echo 'Acquire::https::Timeout "300"; Acquire::http::Timeout "300";' > /etc/apt/apt.conf.d/80-timeout \
  && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && sed -i "s|http://${APT_MIRROR}|https://${APT_MIRROR}|g" /etc/apt/sources.list.d/debian.sources \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g "pnpm@${PNPM_VERSION}" --registry="${NPM_REGISTRY}"
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ ./patches/

FROM base AS dependencies
RUN --mount=type=cache,id=cvory-pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir=/pnpm/store --registry="${NPM_REGISTRY}"

FROM dependencies AS build
COPY src src
COPY prisma prisma
COPY tsconfig.json prisma.config.ts openapi.json ./
RUN pnpm build

FROM dependencies AS production-deps
RUN --mount=type=cache,id=cvory-pnpm-store,target=/pnpm/store \
  pnpm prune --prod --ignore-scripts --yes --store-dir=/pnpm/store --registry="${NPM_REGISTRY}"

FROM base AS fonts
RUN apt-get update && apt-get install -y --no-install-recommends fonts-noto-cjk \
  && rm -rf /var/lib/apt/lists/*

FROM fonts AS runtime-base
ENV NODE_ENV=production APP_ENV=production PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=production-deps /app/node_modules ./node_modules
RUN pnpm exec playwright install-deps chromium \
  && apt-get install -y --no-install-recommends antiword \
  && rm -rf /var/lib/apt/lists/*
RUN fc-cache -f

FROM runtime-base AS browsers
RUN pnpm exec playwright install chromium --only-shell

FROM runtime-base AS runtime
COPY --from=browsers /ms-playwright /ms-playwright
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node openapi.json ./
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
