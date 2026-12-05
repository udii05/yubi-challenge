# syntax=docker/dockerfile:1

FROM node:24.13.0-bookworm-slim@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f AS deps
WORKDIR /app
COPY src/package.json src/package-lock.json src/.npmrc ./
RUN npm ci --no-audit --no-fund

# Fast one-command target: the deterministic engine + CLI, no Next.js build.
# `bash src/run.sh` builds this target and runs the end-to-end sample demo.
# This target installs only the pinned demo runtime (tsx + zod), not the UI tree.
FROM node:24.13.0-bookworm-slim@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f AS demo-deps
WORKDIR /app
COPY src/demo-package.json ./package.json
COPY src/demo-package-lock.json ./package-lock.json
COPY src/.npmrc ./
RUN npm ci --no-audit --no-fund

FROM node:24.13.0-bookworm-slim@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f AS demo
WORKDIR /app
ENV NODE_ENV=production
COPY --from=demo-deps /app/node_modules ./node_modules
COPY src/ ./
CMD ["npm", "run", "demo"]

FROM node:24.13.0-bookworm-slim@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY src/ ./
RUN npm run build

FROM node:24.13.0-bookworm-slim@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/policies ./policies
COPY --from=builder /app/benchmarks ./benchmarks
COPY --from=builder /app/data ./data
COPY --from=builder /app/cli ./cli
COPY --from=builder /app/core ./core
COPY --from=builder /app/adapters ./adapters
COPY --from=builder /app/stores ./stores
COPY --from=builder /app/lib ./lib
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/package.json /app/package-lock.json /app/tsconfig.json /app/next.config.ts ./

EXPOSE 3000

# Production default: the demo. `docker run -p 3000:3000 <image> npm start`
# serves the console from the same image.
CMD ["npm", "run", "demo"]
