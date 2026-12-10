# SR-05: ninguna etapa recibe secretos ni la base de datos; todo se configura al iniciar el contenedor.
# SR-06: imágenes fijadas por digest y ejecución sin privilegios.
FROM oven/bun:1.3.13-slim@sha256:7e8ed3961db1cdedf17d516dda87948cfedbd294f53bf16462e5b57ed3fff0f1 AS bun

FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY --from=build --chown=node:node /app ./
USER node
# SR-03: "::" atiende IPv4 e IPv6, que la red privada de Railway necesita para el túnel.
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "::"]
