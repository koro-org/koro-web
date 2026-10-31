import { createServer, type Server } from 'node:http';

import { faker } from '@faker-js/faker';
import { getResponse, type RequestHandler } from 'msw';

import { getAuditMock } from '@/lib/api/generated/endpoints/audit/audit.msw';
import { getBillingMock } from '@/lib/api/generated/endpoints/billing/billing.msw';
import { getCatalogMock } from '@/lib/api/generated/endpoints/catalog/catalog.msw';
import { getConsentMock } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { getDirectoryMock } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getDiscoveryMock } from '@/lib/api/generated/endpoints/discovery/discovery.msw';
import { getEntitlementsMock } from '@/lib/api/generated/endpoints/entitlements/entitlements.msw';
import { getEventsMock } from '@/lib/api/generated/endpoints/events/events.msw';
import { getFeedMock } from '@/lib/api/generated/endpoints/feed/feed.msw';
import { getFilesMock } from '@/lib/api/generated/endpoints/files/files.msw';
import { getIdentityMock } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { getKvkkMock } from '@/lib/api/generated/endpoints/kvkk/kvkk.msw';
import { getLedgerMock } from '@/lib/api/generated/endpoints/ledger/ledger.msw';
import { getMessagingMock } from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { getNotifyMock } from '@/lib/api/generated/endpoints/notify/notify.msw';
import { getOrdersMock } from '@/lib/api/generated/endpoints/orders/orders.msw';
import { getOrgsMock } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { getOutreachMock } from '@/lib/api/generated/endpoints/outreach/outreach.msw';
import { getPartiesMock } from '@/lib/api/generated/endpoints/parties/parties.msw';
import { getPaymentsMock } from '@/lib/api/generated/endpoints/payments/payments.msw';
import { getStatsMock } from '@/lib/api/generated/endpoints/stats/stats.msw';
import { getStudentsMock } from '@/lib/api/generated/endpoints/students/students.msw';
import { getTalentMock } from '@/lib/api/generated/endpoints/talent/talent.msw';

import { fixtureHandlers } from './fixtures';

/**
 * Go API'nin uçtan uca test taklidi (WEB-048c): Next sunucusu (`KORO_API_INTERNAL_URL`) ve tarayıcı istekleri
 * (`page.route` → buraya) aynı yanıtları alır. Yanıtlar sözleşmeden üretilmiş Orval MSW işleyicilerinden (her uç
 * için geçerli biçim); kritik sayfaların verisi `fixtures.ts`'te sabit. Faker her istekte yol + sorguya göre
 * tohumlanır ve istekler sırayla işlenir: aynı istek her koşuda aynı yanıtı alır (axe ve 360 px sonucu kararlı).
 * Rastgele değerler arayüzü bozmasın diye yanıt `sanitize` edilir (geçerli saat dilimi, para birimi, makul sayı).
 */
const handlers: RequestHandler[] = [
  ...fixtureHandlers,
  ...[
    getAuditMock,
    getBillingMock,
    getCatalogMock,
    getConsentMock,
    getDirectoryMock,
    getDiscoveryMock,
    getEntitlementsMock,
    getEventsMock,
    getFeedMock,
    getFilesMock,
    getIdentityMock,
    getKvkkMock,
    getLedgerMock,
    getMessagingMock,
    getNotifyMock,
    getOrdersMock,
    getOrgsMock,
    getOutreachMock,
    getPartiesMock,
    getPaymentsMock,
    getStatsMock,
    getStudentsMock,
    getTalentMock,
  ].flatMap((mock) => mock()),
];

function seedFor(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  return Math.abs(hash);
}

/** Rastgele değerlerin arayüzü çökertmemesi için alan adına göre düzeltme (sözleşme biçimi korunur). */
export function sanitize(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return value.slice(0, 4).map((v) => sanitize(v, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sanitize(v, k)]));
  }
  if (typeof value === 'string') {
    if (/timezone$/i.test(key)) return 'Europe/Istanbul';
    if (/currency$/i.test(key)) return 'TRY';
    return value;
  }
  if (typeof value === 'number' && Number.isInteger(value) && Math.abs(value) > 100_000) {
    return value % 100_000;
  }
  return value;
}

let queue: Promise<unknown> = Promise.resolve();

/** Tek isteğin yanıtı (sıralı; faker tohumu isteğe bağlı). Eşleşmeyen istek 404 problem+json. */
export function respond(
  request: Request,
): Promise<{ status: number; headers: Headers; body: string }> {
  const run = async () => {
    const url = new URL(request.url);
    faker.seed(seedFor(`${request.method} ${url.pathname}${url.search}`));
    const response = await getResponse(handlers, request);
    if (!response) {
      console.warn(`[mock-api] eşleşmeyen istek: ${request.method} ${url.pathname}`);
      return {
        status: 404,
        headers: new Headers({ 'content-type': 'application/problem+json' }),
        body: JSON.stringify({
          type: 'about:blank',
          title: 'not found',
          status: 404,
          code: 'e2e.unmocked',
        }),
      };
    }
    const text = await response.text();
    const type = response.headers.get('content-type') ?? '';
    const body = type.includes('json') && text ? JSON.stringify(sanitize(JSON.parse(text))) : text;
    return { status: response.status, headers: response.headers, body };
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

export function startMockApi(port: number): Promise<Server> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const request = new Request(`http://127.0.0.1:${port}${req.url}`, {
        method: req.method,
        headers: Object.entries(req.headers).flatMap(([k, v]) =>
          v === undefined ? [] : [[k, Array.isArray(v) ? v.join(', ') : v] as [string, string]],
        ),
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      });
      respond(request)
        .then(({ status, headers, body: out }) => {
          headers.delete('content-length');
          headers.delete('content-encoding');
          res.writeHead(status, Object.fromEntries(headers));
          res.end(out);
        })
        .catch((error: unknown) => {
          console.error('[mock-api]', error);
          res.writeHead(500, { 'content-type': 'text/plain' });
          res.end('mock-api error');
        });
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
