# Licentic API
# Build: docker build -t licentic-api ./backend      Config comes from the environment at runtime (never baked in).

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Exact, reproducible install of production dependencies only
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --chown=node:node . .

# The official image ships an unprivileged "node" user
USER node
EXPOSE 4000

# Liveness: the container is restarted when the process stops answering
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/health > /dev/null || exit 1

CMD ["node", "server.js"]
