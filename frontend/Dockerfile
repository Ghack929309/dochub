## ─── Stage 1: install all deps (dev + prod) for the build ───────────────────
FROM node:20-slim AS development-dependencies-env
COPY ./package.json ./package-lock.json /app/
WORKDIR /app
RUN npm ci


## ─── Stage 2: install prod-only deps for the runtime image ──────────────────
FROM node:20-slim AS production-dependencies-env
COPY ./package.json ./package-lock.json /app/
WORKDIR /app
RUN npm ci --omit=dev


## ─── Stage 3: build the application ─────────────────────────────────────────
FROM node:20-slim AS build-env

# Accept Vite build-time variables.
# VITE_* values are baked into the browser bundle during `npm run build`.
# Set these as Build Arguments in Coolify — NOT as runtime environment variables.
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

# Install all deps directly in this stage — do NOT copy node_modules from
# development-dependencies-env. Docker caches that stage independently and
# a stale cache will be missing newly-added devDependency binaries (e.g.
# react-router CLI), causing "react-router: not found" at build time.
COPY ./package.json ./package-lock.json /app/
WORKDIR /app
# Force NODE_ENV=development so npm ci always installs devDependencies.
# Coolify may pass NODE_ENV=production at build time, which causes npm ci
# to skip devDeps (including @react-router/dev → react-router binary).
RUN NODE_ENV=development npm ci

COPY . /app/

# Generate Prisma client before building (schema output is prisma/generated/prisma)
RUN npx prisma generate
# Use npx to invoke react-router directly from node_modules/.bin, bypassing
# any PATH injection issues that affect `npm run build` in CI environments.
RUN npx react-router build


## ─── Stage 4: production runtime ─────────────────────────────────────────────
FROM node:20-slim
# Runtime shared libs for the canvas native binary (jscanify).
# Only needed if the SSR server bundle loads canvas; cheap to include as a safeguard.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libcairo2 libpango-1.0-0 libjpeg62-turbo libgif7 libpixman-1-0 \
    && rm -rf /var/lib/apt/lists/*
COPY ./package.json ./package-lock.json /app/
COPY --from=production-dependencies-env /app/node_modules /app/node_modules
COPY --from=build-env /app/build /app/build
# Prisma client is generated to prisma/generated/prisma — copy the actual output path
COPY --from=build-env /app/prisma/generated /app/prisma/generated
# Cluster server entry — runs N workers (up to 4) on separate event loops
# COPY server.mjs /app/server.mjs
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "run", "start"]

# # react-router-serve runs a single process. server.mjs spawns up to 4 worker
# # processes via Node.js cluster so one blocking SSR render can't stall others.
# CMD ["node", "server.mjs"]
