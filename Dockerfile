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


# Stage 2: Build Next.js application
FROM base AS builder

ARG BASE_URL
ENV BASE_URL=${BASE_URL}
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Ensure public exists, even if currently empty
RUN mkdir -p public
# even tho backend isn't working, just because prisma is in the project, typescript checks it
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" pnpm db:generate
RUN pnpm build


# Stage 3: Production image
FROM node:22-bookworm-slim AS runner

ARG BASE_URL

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV BASE_URL=${BASE_URL}
ENV PORT=10000
ENV HOSTNAME="0.0.0.0"

WORKDIR /app

# Create non-root user
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs

# Copy standalone build
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 10000

CMD ["node", "server.js"]
