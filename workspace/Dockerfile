# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
ARG NPM_REGISTRY=https://registry.npmjs.org
ARG PNPM_VERSION=12.4.2
ENV NEXT_TELEMETRY_DISABLED=1
ENV npm_config_registry=${NPM_REGISTRY}
RUN npm install -g "pnpm@${PNPM_VERSION}" --registry="${NPM_REGISTRY}"
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=cvory-pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir=/pnpm/store --registry="${NPM_REGISTRY}"

FROM deps AS build
COPY . .
ARG WORKSPACE_PUBLIC_URL=http://127.0.0.1:4401
ENV WORKSPACE_STANDALONE=1
RUN pnpm build

FROM node:24-bookworm-slim AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
