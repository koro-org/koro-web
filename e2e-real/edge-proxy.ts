import http from 'node:http';
import net from 'node:net';

/**
 * Kenar vekili: üretimdeki Traefik'in yerine (teknik rapor §2.2) tek origin'de `/api/v1/*` → Go, gerisi → Next
 * üretim sunucusu. Next üretimde `/api/v1`'i vekillemez (`next.config.ts` rewrite yalnız `next dev`'de); tarayıcının
 * aynı origin istekleri, `__Host-` oturum cookie'si ve Go'nun `CrossOriginProtection`'ı üretimdeki gibi çalışsın diye
 * gerçek bir ters vekil gerekir. `Host` korunur (Traefik gibi); `X-Forwarded-*` eklenir. Upgrade (WebSocket) Go'ya
 * geçer. Yalnız uçtan uca test içindir; Playwright koşucusunun sürecinde çalışır (`global-setup.ts`).
 *
 * Nesne depolama (WEB-064): yığının bucket yolları (`/<bucket>/…`, path-style) SeaweedFS'e gider. Go imzalı yükleme ve
 * indirme adreslerini bu origin için imzalar (`e2e-real/compose.yaml` `S3_PRESIGN_ENDPOINT`), böylece tarayıcının
 * doğrudan `PUT`'u CSP `connect-src 'self'` içinde kalır. Üretim derlemesi `KORO_STORAGE_ORIGIN`'e yalnız https kabul
 * eder (`lib/security/csp.ts`); http'deki yerel depolamayı ayrı origin olarak açmanın yolu yok. İmza `Host`'u kapsar:
 * başlıklar olduğu gibi geçer (`X-Forwarded-*` eklenmez; SeaweedFS imzayı onlarla da hesaplayabilir).
 */
export type EdgeProxyOptions = {
  port: number;
  webPort: number;
  apiUrl: string;
  storageUrl: string;
  storageBuckets: readonly string[];
};

const API_PREFIX = '/api/v1/';

type Upstream = { host: string; port: number; storage: boolean };

function upstreamFor(url: string | undefined, o: EdgeProxyOptions): Upstream {
  if (url === '/api/v1' || url?.startsWith(API_PREFIX)) {
    const api = new URL(o.apiUrl);
    return { host: api.hostname, port: Number(api.port || 80), storage: false };
  }
  if (o.storageBuckets.some((bucket) => url?.startsWith(`/${bucket}/`))) {
    const storage = new URL(o.storageUrl);
    return { host: storage.hostname, port: Number(storage.port || 80), storage: true };
  }
  return { host: '127.0.0.1', port: o.webPort, storage: false };
}

function forwardedHeaders(req: http.IncomingMessage): http.OutgoingHttpHeaders {
  const remote = req.socket.remoteAddress ?? '127.0.0.1';
  const prior = req.headers['x-forwarded-for'];
  return {
    ...req.headers,
    'x-forwarded-for': prior ? `${String(prior)}, ${remote}` : remote,
    'x-forwarded-host': req.headers.host,
    'x-forwarded-proto': 'http',
  };
}

export function startEdgeProxy(options: EdgeProxyOptions): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const target = upstreamFor(req.url, options);
    const upstream = http.request(
      {
        host: target.host,
        port: target.port,
        method: req.method,
        path: req.url,
        headers: target.storage ? req.headers : forwardedHeaders(req),
      },
      (response) => {
        // Ham başlıklar: birden çok `Set-Cookie` olduğu gibi geçer.
        res.writeHead(response.statusCode ?? 502, response.statusMessage, response.rawHeaders);
        response.pipe(res);
      },
    );
    upstream.on('error', (error) => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`edge-proxy: ${target.host}:${target.port} ulaşılamadı (${error.message})`);
    });
    req.pipe(upstream);
  });

  server.on('upgrade', (req, socket, head) => {
    const target = upstreamFor(req.url, options);
    const upstream = net.connect(target.port, target.host, () => {
      const headers = forwardedHeaders(req);
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (const [key, value] of Object.entries(headers)) {
        if (value === undefined) continue;
        for (const v of Array.isArray(value) ? value : [value]) lines.push(`${key}: ${v}`);
      }
      upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head.length > 0) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    const close = () => {
      socket.destroy();
      upstream.destroy();
    };
    upstream.on('error', close);
    socket.on('error', close);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    // Adressiz: çift yığın (`localhost` tarayıcıda ::1'e de çözülebilir).
    server.listen(options.port, () => resolve(server));
  });
}
