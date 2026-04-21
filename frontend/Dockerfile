## ─── Stage 1: install all deps (dev + prod) for the build ───────────────────
FROM node:20-alpine AS development-dependencies-env
# canvas (jscanify dep) requires Python + C++ build tools on Alpine
RUN apk add --no-cache python3 make g++ cairo-dev pango-dev libjpeg-turbo-dev giflib-dev pixman-dev
COPY ./package.json ./package-lock.json /app/
WORKDIR /app
RUN npm ci


## ─── Stage 2: install prod-only deps for the runtime image ──────────────────
FROM node:20-alpine AS production-dependencies-env
# canvas (jscanify dep) requires Python + C++ build tools on Alpine
RUN apk add --no-cache python3 make g++ cairo-dev pango-dev libjpeg-turbo-dev giflib-dev pixman-dev
COPY ./package.json ./package-lock.json /app/
WORKDIR /app
RUN npm ci --omit=dev


## ─── Stage 3: build the application ─────────────────────────────────────────
FROM node:20-alpine AS build-env

# Accept Vite build-time variables.
# VITE_* values are baked into the browser bundle during `npm run build`.
# Set these as Build Arguments in Coolify — NOT as runtime environment variables.
ARG VITE_API_URL
ARG VITE_SCANBOT_LICENSE_KEY
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SCANBOT_LICENSE_KEY=$VITE_SCANBOT_LICENSE_KEY

COPY . /app/
COPY --from=development-dependencies-env /app/node_modules /app/node_modules
WORKDIR /app

# Generate Prisma client before building (schema output is prisma/generated/prisma)
RUN npx prisma generate
RUN npm run build


## ─── Stage 4: production runtime ─────────────────────────────────────────────
FROM node:20-alpine
# Runtime shared libs required by the canvas native binary (jscanify)
RUN apk add --no-cache cairo pango libjpeg-turbo giflib pixman
COPY ./package.json ./package-lock.json /app/
COPY --from=production-dependencies-env /app/node_modules /app/node_modules
COPY --from=build-env /app/build /app/build
# Prisma client is generated to prisma/generated/prisma — copy the actual output path
COPY --from=build-env /app/prisma/generated /app/prisma/generated
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "run", "start"]
