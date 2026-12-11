# Contexto de build: raíz del repo (necesita docs/contracts/openapi.yaml para pnpm gen:api)
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo/web
COPY web/package.json web/pnpm-lock.yaml* ./
RUN --mount=type=cache,target=/pnpm/store pnpm install --frozen-lockfile --store-dir=/pnpm/store
COPY docs/contracts /repo/docs/contracts
COPY web/ ./
ARG VITE_MAPBOX_ACCESS_TOKEN=""
ENV VITE_MAPBOX_ACCESS_TOKEN=${VITE_MAPBOX_ACCESS_TOKEN}
RUN pnpm build

# Runs as a non-root user and listens on 8080 (audit M-08).
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY web/proxy-headers.inc /etc/nginx/conf.d/proxy-headers.inc
COPY --from=build /repo/web/dist /usr/share/nginx/html
EXPOSE 8080
