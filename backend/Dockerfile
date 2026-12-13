FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* && npm install -g pnpm@12.4.2
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
FROM base AS dependencies
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY src src
COPY prisma prisma
COPY tsconfig.json prisma.config.ts openapi.json ./
RUN pnpm build

FROM dependencies AS production-deps
RUN pnpm prune --prod --ignore-scripts --yes

FROM base AS fonts
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
 && apt-get update && apt-get -o Acquire::https::Timeout=300 install -y --no-install-recommends fonts-noto-cjk

FROM fonts AS runtime-base
ENV NODE_ENV=production APP_ENV=production PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=production-deps /app/node_modules ./node_modules
RUN echo 'Acquire::https::Timeout "300";' > /etc/apt/apt.conf.d/80-timeout \
 && pnpm exec playwright install-deps chromium \
 && apt-get install -y --no-install-recommends antiword \
 && rm -rf /var/lib/apt/lists/*
RUN fc-cache -f

FROM runtime-base AS browsers
RUN pnpm exec playwright install chromium --only-shell

FROM runtime-base AS runtime
COPY --from=browsers /ms-playwright /ms-playwright
COPY --from=build /app/dist ./dist
COPY openapi.json ./
USER node
EXPOSE 3001
CMD ["node","dist/main.js"]
