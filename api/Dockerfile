# Contexto de build: raíz del repositorio (docker compose lo configura).
FROM node:22-slim AS build
WORKDIR /app
COPY api/package*.json ./
RUN npm ci
COPY api/tsconfig.json api/nest-cli.json ./
COPY api/src ./src
COPY api/scripts ./scripts
RUN npx tsc -p .

FROM node:22-slim AS runtime
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv python3-pip \
    && rm -rf /var/lib/apt/lists/*
# Pipeline de limpieza (Python): D-026 / D-028
COPY api/pipeline/requirements.lock /opt/pipeline/requirements.lock
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir --only-binary=:all: -r /opt/pipeline/requirements.lock
COPY api/pipeline/src /opt/pipeline/src
ENV PIPELINE_PYTHON=/opt/venv/bin/python PIPELINE_SRC=/opt/pipeline/src
WORKDIR /app
COPY api/package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY api/sql ./sql
COPY api/data ./data
# Runs as the unprivileged `node` user (audit M-08); the pipeline only writes to the OS temp dir.
USER node
EXPOSE 3000
CMD ["node", "dist/src/main.js"]

FROM runtime AS demo
COPY --chown=node:node data/official-sample/inmuebles.csv data/official-sample/hogares.csv data/official-sample/zonas_amenaza.geojson /sample/

FROM runtime AS production
