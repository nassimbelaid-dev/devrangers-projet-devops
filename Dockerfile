
# syntax=docker/dockerfile:1

ARG BASE_URL=http://localhost:3000

# Base image
FROM node:22-bookworm-slim AS base

WORKDIR /app

RUN npm install --global pnpm@10.8.1


# Stage 1: Install dependencies
FROM base AS deps

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./

RUN pnpm install --frozen-lockfile


# Stage 2: Build application
FROM base AS builder

ARG BASE_URL

ENV BASE_URL=${BASE_URL}
ENV NEXT_TELEMETRY_DISABLED=1

# Build-time placeholder. Never used as the production database.
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN mkdir -p public

# Generate Prisma Client
RUN pnpm db:generate

RUN pnpm typecheck

# Build Next.js
RUN pnpm build


# Stage 3: Production image
FROM node:22-bookworm-slim AS runner

ARG BASE_URL

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV BASE_URL=${BASE_URL}
ENV PORT=10000
ENV HOSTNAME="0.0.0.0"
ENV FILE_STORAGE_DIR=/app/.private-files

WORKDIR /app

# Create non-root user
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs

# Copy standalone application
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Prisma production migration tooling
COPY --from=builder --chown=nextjs:nodejs /app/node_modules /opt/migrator/node_modules
COPY --from=builder --chown=nextjs:nodejs /app/prisma /opt/migrator/prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts /opt/migrator/prisma.config.ts

RUN install -d -m 0700 -o nextjs -g nodejs "$FILE_STORAGE_DIR"

USER nextjs

EXPOSE 10000

CMD ["node", "server.js"]
