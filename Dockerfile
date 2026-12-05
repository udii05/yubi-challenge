# syntax=docker/dockerfile:1

FROM node:24.13.0-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

FROM node:24.13.0-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24.13.0-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/src ./src
COPY --from=builder /app/policies ./policies
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/benchmarks ./benchmarks
COPY --from=builder /app/data ./data
COPY --from=builder /app/package.json /app/package-lock.json /app/tsconfig.json /app/next.config.ts /app/vitest.config.ts ./

EXPOSE 3000

# The default command is the one-command proof: sample audit + adversarial suite
# + evidence chain. Run `docker run -p 3000:3000 <image> npm start` for the UI.
CMD ["npm", "run", "demo"]
