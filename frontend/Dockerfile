# syntax=docker/dockerfile:1.7
# ---------- Stage 1: build the React app ----------
FROM node:22.24.0-alpine3.25 AS build
WORKDIR /app

COPY package.json package-lock.json ./
# --ignore-scripts blocks dependency lifecycle scripts during installation
RUN npm ci --ignore-scripts --no-audit --no-fund && npm cache clean --force

COPY index.html vite.config.js ./
COPY src ./src
RUN npm run build

# ---------- Stage 2: unprivileged nginx on port 8080 ----------
FROM nginxinc/nginx-unprivileged:1.31-alpine3.24 AS runtime

# Patch Alpine packages in the pinned base image (security fixes published after the tag)
USER root
RUN apk upgrade --no-cache && rm -rf /var/cache/apk/*

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html

# nginx-unprivileged runs as uid 101 (non-root) and listens on 8080
USER 101

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
