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

FROM deps AS builder
ARG NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4400/api
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
