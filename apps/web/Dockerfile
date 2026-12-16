# ── Stage 1: Build static Next.js export ───────────────────────────
FROM node:22-slim AS builder

RUN corepack enable && corepack prepare pnpm@10.26.2 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages/ packages/
COPY apps/web/package.json apps/web/

RUN pnpm install --no-frozen-lockfile --ignore-scripts

COPY apps/web/ apps/web/

ARG NEXT_PUBLIC_SERVER_BASE_URL=https://studio.riffwave.top
ENV NEXT_PUBLIC_SERVER_BASE_URL=${NEXT_PUBLIC_SERVER_BASE_URL}
ENV NEXT_TELEMETRY_DISABLED=1

RUN pnpm --filter @loomic/shared build && pnpm --filter @loomic/web build

# ── Stage 2: Ultra-lightweight Nginx static runtime (~10MB RAM) ────
FROM nginx:1.27-alpine AS production

COPY --from=builder /app/apps/web/out /usr/share/nginx/html

RUN cat <<'EOF' > /etc/nginx/conf.d/default.conf
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location /_next/static/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location / {
        try_files $uri $uri.html $uri/ /index.html;
    }
}
EOF

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
