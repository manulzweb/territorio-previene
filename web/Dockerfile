# Contexto de build: raíz del repo (necesita docs/contracts/openapi.yaml para pnpm gen:api)
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY docs/contracts ./docs/contracts
WORKDIR /repo/web
COPY web/package.json web/pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm build

# Runs as a non-root user and listens on 8080 (audit M-08).
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY web/proxy-headers.inc /etc/nginx/conf.d/proxy-headers.inc
COPY --from=build /repo/web/dist /usr/share/nginx/html
EXPOSE 8080
