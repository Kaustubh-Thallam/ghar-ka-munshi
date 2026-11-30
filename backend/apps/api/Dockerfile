FROM node:22-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.5.2 --activate

FROM base AS builder
WORKDIR /app

# Build frontend
COPY frontend/package.json frontend/pnpm-lock.yaml* frontend/pnpm-workspace.yaml frontend/tsconfig.json frontend/tsconfig.node.json ./frontend/
RUN cd frontend && pnpm install --frozen-lockfile
COPY frontend/index.html frontend/node.d.ts frontend/postcss.config.js frontend/tailwind.config.ts frontend/vite.config.ts frontend/vite-env.d.ts ./frontend/
COPY frontend/public ./frontend/public
COPY frontend/src ./frontend/src
RUN cd frontend && pnpm build

# Build backend
COPY backend/package.json backend/pnpm-lock.yaml backend/pnpm-workspace.yaml backend/tsconfig.base.json ./backend/
COPY backend/packages/shared/package.json backend/packages/shared/tsconfig.json ./backend/packages/shared/
COPY backend/apps/api/package.json backend/apps/api/tsconfig.json ./backend/apps/api/
RUN cd backend && pnpm install --frozen-lockfile
COPY backend/packages/shared/src ./backend/packages/shared/src
COPY backend/apps/api/src ./backend/apps/api/src
RUN cd backend && pnpm -r build && CI=true pnpm prune --prod

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=builder --chown=node:node /app/backend/package.json /app/backend/pnpm-workspace.yaml ./backend/
COPY --from=builder --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --from=builder --chown=node:node /app/backend/packages/shared/package.json ./backend/packages/shared/
COPY --from=builder --chown=node:node /app/backend/packages/shared/dist ./backend/packages/shared/dist
COPY --from=builder --chown=node:node /app/backend/packages/shared/node_modules ./backend/packages/shared/node_modules
COPY --from=builder --chown=node:node /app/backend/apps/api/package.json ./backend/apps/api/
COPY --from=builder --chown=node:node /app/backend/apps/api/dist ./backend/apps/api/dist
COPY --from=builder --chown=node:node /app/backend/apps/api/src/db/migrations ./backend/apps/api/src/db/migrations
COPY --from=builder --chown=node:node /app/backend/apps/api/node_modules ./backend/apps/api/node_modules
COPY --from=builder --chown=node:node /app/frontend/dist ./frontend/dist
USER node
EXPOSE 8080
CMD ["node", "backend/apps/api/dist/server.js"]
