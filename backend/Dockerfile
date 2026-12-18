# syntax=docker/dockerfile:1.7
# ---------- Stage 1: production dependencies ----------
FROM node:22.24.0-bookworm-slim AS deps
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# --ignore-scripts blocks dependency lifecycle scripts; bcrypt is the only package
# that needs its install step, so it is rebuilt explicitly (downloads prebuilt binary).
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm rebuild bcrypt --no-audit --no-fund \
    && npm cache clean --force

# ---------- Stage 2: minimal, patched runtime ----------
FROM node:22.24.0-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

# 1) Patch Debian packages in the pinned base image (security fixes published after the tag).
# 2) Drop the npm CLI bundled with the Node image: it is never used at runtime and its
#    dependency tree would otherwise ship unnecessary packages inside the container.
RUN apt-get update \
    && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node scripts ./scripts

# Run as the unprivileged "node" user (uid 1000)
USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
