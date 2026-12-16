# check=skip=SecretsUsedInArgOrEnv
# The secret ENV vars below are declared empty on purpose, so bunny.net lists
# them in the Magic Containers dashboard. No value is baked into the image, so
# BuildKit's SecretsUsedInArgOrEnv warning is a false positive.

# Builds the editor in a throwaway stage, then runs the server with production
# packages only. The server's TypeScript runs directly on Node, so src/ is copied
# as it is.

FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# Only what the build needs, so a local .env can never end up in a layer.
COPY tsconfig.json vite.config.ts ./
COPY scripts/prerender.ts ./scripts/
COPY src ./src
RUN npm run build

FROM node:26-slim
# Every setting the server reads, declared so bunny.net detects them and only
# the values have to be filled in (only ENV, not ARG, ends up in the image
# config it reads). The empty GitHub and SECRET_KEY values are required: the
# server refuses to start without them. The GITHUB_APP_* values set up backup
# access and stay empty without it. The OPERATOR_* values fill in the legal
# pages. See docs/reference/configuration.md.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/githubstats.db \
    BASE_URL=https://readme.cards \
    GITHUB_CLIENT_ID="" \
    GITHUB_CLIENT_SECRET="" \
    SECRET_KEY="" \
    CARD_CACHE_SECONDS=1800 \
    DATA_TTL_MINUTES=60 \
    LOC_MAX_REPO_MB=300 \
    BUNNY_API_KEY="" \
    GITHUB_APP_ID="" \
    GITHUB_APP_PRIVATE_KEY="" \
    OPERATOR_NAME="" \
    OPERATOR_ADDRESS="" \
    OPERATOR_EMAIL="" \
    OPERATOR_HOSTING=""
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY --from=build /app/dist ./dist
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "src/server/main.ts"]
