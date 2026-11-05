# syntax=docker/dockerfile:1
# koro-web: Next.js standalone çıktısı, tek container (teknik rapor §4.4: MVP'de tek instance).
# Üretim dağıtımı: koro-infra stacks/<env>/app.stack.yaml (OPS-006/OPS-007). Sözleşme: port 3000, GET /healthz,
# sırlar *_FILE ile (/run/secrets), SIGTERM'de boşaltma (src/lib/shutdown.ts).
# Taban imaj sürüm + digest ile sabit (Renovate günceller).
ARG NODE_IMAGE=node:24.22.1-alpine@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# postinstall (API istemcisi üretimi) builder aşamasında, kaynaklar kopyalandıktan sonra çalışır.
RUN npm ci --ignore-scripts --no-audit

FROM ${NODE_IMAGE} AS builder
WORKDIR /app
# CI (image.yml) git SHA'sını verir → Next `deploymentId` (sürüm kayması: dağıtımdan sonra eski sekme yeni sürümü
# görünce tam yeniden yüklenir; next.config.ts). Boşsa (yerel/PR derlemesi) deploymentId yok.
ARG GIT_SHA=
ENV NEXT_TELEMETRY_DISABLED=1 \
    KORO_DEPLOYMENT_ID=${GIT_SHA}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run api:gen && npm run build

FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# Çalışma anında paket yöneticisi gerekmez (CMD/HEALTHCHECK yalnız `node`). Taban imajın paketlediği npm, corepack ve
# yarn kaldırılır: kendi bağımlılıkları (ör. npm'in brace-expansion/undici kopyaları) Trivy'de HIGH verip yayını
# durduruyordu (WEB-066) ve uygulamanın lockfile'ıyla düzeltilemez; ayrıca saldırı yüzeyi küçülür.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-v* \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
# node imajındaki yetkisiz `node` kullanıcısı (uid 1000).
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
# Canlılık (Swarm stack'i kendi healthcheck'ini de tanımlar; düz `docker run` için de geçerli olsun).
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# SIGTERM'i doğrudan node alır (PID 1, shell yok). Kapanış: /healthz 503 → KORO_SHUTDOWN_DELAY_SECONDS (üretimde
# varsayılan 15) boyunca hizmet → Next süren istekleri bitirip çıkar. Swarm stop_grace_period bunun üstünde olmalı.
CMD ["node", "server.js"]
