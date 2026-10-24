# syntax=docker/dockerfile:1
# koro-web: Next.js standalone çıktısı, tek container (teknik rapor §4.4: MVP'de tek instance).
# Üretim dağıtımı (Dokploy, Traefik /api/* → Go, stop grace period) OPS-006'da.
# Taban imaj sürüm + digest ile sabit (Renovate günceller).
ARG NODE_IMAGE=node:24.22.1-alpine@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# postinstall (API istemcisi üretimi) builder aşamasında, kaynaklar kopyalandıktan sonra çalışır.
RUN npm ci --ignore-scripts --no-audit

FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run api:gen && npm run build

FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# node imajındaki yetkisiz `node` kullanıcısı (uid 1000).
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
# SIGTERM'i doğrudan node alır (PID 1, shell yok); drain süresi orkestratörde (Dokploy stop grace period).
CMD ["node", "server.js"]
