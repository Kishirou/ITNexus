# For container hosts such as Northflank. Your own server uses deploy/native/install.sh instead.
FROM node:22-bookworm-slim AS web
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server/src ./src
COPY server/scripts ./scripts
COPY server/migrations ./migrations
COPY --from=web /build/server/public ./public
USER node
EXPOSE 8080
CMD ["node", "src/index.js"]
