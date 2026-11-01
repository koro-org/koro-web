import http from 'node:http';
import net from 'node:net';

/**
 * Kenar vekili: üretimdeki Traefik'in yerine (teknik rapor §2.2) tek origin'de `/api/v1/*` → Go, gerisi → Next
 * üretim sunucusu. Next üretimde `/api/v1`'i vekillemez (`next.config.ts` rewrite yalnız `next dev`'de); tarayıcının
 * aynı origin istekleri, `__Host-` oturum cookie'si ve Go'nun `CrossOriginProtection`'ı üretimdeki gibi çalışsın diye
 * gerçek bir ters vekil gerekir. `Host` korunur (Traefik gibi); `X-Forwarded-*` eklenir. Upgrade (WebSocket) Go'ya
 * geçer. Yalnız uçtan uca test içindir; Playwright koşucusunun sürecinde çalışır (`global-setup.ts`).
 */
export type EdgeProxyOptions = { port: number; webPort: number; apiUrl: string };

const API_PREFIX = '/api/v1/';

function upstreamFor(url: string | undefined, webPort: number, api: URL) {
  if (url === '/api/v1' || url?.startsWith(API_PREFIX)) {
    return { host: api.hostname, port: Number(api.port || 80) };
  }
  return { host: '127.0.0.1', port: webPort };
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

export function startEdgeProxy({ port, webPort, apiUrl }: EdgeProxyOptions): Promise<http.Server> {
  const api = new URL(apiUrl);
  const server = http.createServer((req, res) => {
    const target = upstreamFor(req.url, webPort, api);
    const upstream = http.request(
      { ...target, method: req.method, path: req.url, headers: forwardedHeaders(req) },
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
    const target = upstreamFor(req.url, webPort, api);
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
    server.listen(port, () => resolve(server));
  });
}
