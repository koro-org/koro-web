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
import { getIngestMock } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import { getKvkkMock } from '@/lib/api/generated/endpoints/kvkk/kvkk.msw';
import { getLedgerMock } from '@/lib/api/generated/endpoints/ledger/ledger.msw';
import { getMessagingMock } from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { getNotifyMock } from '@/lib/api/generated/endpoints/notify/notify.msw';
import { getOrdersMock } from '@/lib/api/generated/endpoints/orders/orders.msw';
import { getOrgsMock } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { getOutreachMock } from '@/lib/api/generated/endpoints/outreach/outreach.msw';
import { getPartiesMock } from '@/lib/api/generated/endpoints/parties/parties.msw';
import { getPaymentsMock } from '@/lib/api/generated/endpoints/payments/payments.msw';
import { getPipelineMock } from '@/lib/api/generated/endpoints/pipeline/pipeline.msw';
import { getRecommendMock } from '@/lib/api/generated/endpoints/recommend/recommend.msw';
import { getStatsMock } from '@/lib/api/generated/endpoints/stats/stats.msw';
import { getStudentsMock } from '@/lib/api/generated/endpoints/students/students.msw';
import { getTalentMock } from '@/lib/api/generated/endpoints/talent/talent.msw';

import { FIXTURE_ORG_KINDS, fixtureHandlers } from './fixtures';
import { INQUIRIES_RESET_PATH } from './inquiries';
import { RAW_HEADER } from './pipeline';

/**
 * Go API'nin uçtan uca test taklidi (WEB-048c): Next sunucusu (`KORO_API_INTERNAL_URL`) ve tarayıcı istekleri
 * (`page.route` → buraya) aynı yanıtları alır. Yanıtlar sözleşmeden üretilmiş Orval MSW işleyicilerinden (her uç
 * için geçerli biçim); kritik sayfaların verisi `fixtures.ts`'te sabit. Faker her istekte yol + sorguya göre
 * tohumlanır ve istekler sırayla işlenir: aynı istek her koşuda aynı yanıtı alır (axe ve 360 px sonucu kararlı).
 * Rastgele değerler arayüzü bozmasın diye yanıt `sanitize` edilir (geçerli saat dilimi, para birimi, makul sayı).
 */
const generatedHandlers: RequestHandler[] = [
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
  getIngestMock,
  getKvkkMock,
  getLedgerMock,
  getMessagingMock,
  getNotifyMock,
  getOrdersMock,
  getOrgsMock,
  getOutreachMock,
  getPartiesMock,
  getPaymentsMock,
  getPipelineMock,
  getRecommendMock,
  getStatsMock,
  getStudentsMock,
  getTalentMock,
].flatMap((mock) => mock());

function seedFor(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  return Math.abs(hash);
}

/** Grafiği çizen zaman serileri kısaltılmaz (WEB-202): dört nokta çizgiyi ve boş haftaları göstermez. */
const SERIES = ['days', 'monthly', 'active_students_weekly'];

/** Rastgele değerlerin arayüzü çökertmemesi için alan adına göre düzeltme (sözleşme biçimi korunur). */
export function sanitize(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) {
    return (SERIES.includes(key) ? value : value.slice(0, 4)).map((v) => sanitize(v, key));
  }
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

/**
 * Org panelinin ayrıntı sayfaları kaydın yoldaki org'a ait olduğunu denetler (başka org'un kaydı → 404; ör. teklif
 * `seller.org_id`, sipariş alıcı görünümü / satıcı kalemi, fatura düzenleyeni, hakediş `org_id`). Üretilmiş yanıt
 * rastgele org taşır; WEB-059 kapsamı her ayrıntı ekranını açabilsin diye isteğin yolunda sabit bir kuruluşun kimliği
 * varsa (`/orgs/<org>/…` ya da e2e'nin org panelinde kayıt kimliği olarak verdiği org kimliği, ör. `/orders/<org>`)
 * yanıtın **üst düzey** sahiplik alanları o kuruluşa çevrilir. Liste öğelerine dokunulmaz (anahtarlar tekil kalır).
 */
export function adoptOrg(body: unknown, path: string): unknown {
  const orgId = Object.keys(FIXTURE_ORG_KINDS).find((id) => path.includes(id));
  if (!orgId || !body || typeof body !== 'object' || Array.isArray(body)) return body;
  const out: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  const own = (value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value) && 'org_id' in value
      ? { ...value, org_id: orgId }
      : value;
  for (const key of ['org_id', 'seller_org_id', 'issuer_org_id']) {
    if (key in out) out[key] = orgId;
  }
  for (const key of ['seller', 'org']) {
    if (key in out) out[key] = own(out[key]);
  }
  if (Array.isArray(out.lines)) {
    out.lines = out.lines.map((line: unknown) =>
      line && typeof line === 'object' && 'seller' in line
        ? { ...line, seller: own((line as { seller: unknown }).seller) }
        : line,
    );
  }
  const company = FIXTURE_ORG_KINDS[orgId] === 'company';
  // Sipariş: şirket paneli alıcı görünümünü, satıcı panelleri satıcı görünümünü çizer.
  if (out.view === 'buyer' || out.view === 'seller') out.view = company ? 'buyer' : 'seller';
  // Fatura: taraf alanları isteğe bağlı (üretilen yanıtta olmayabilir); şirket alıcı, satıcı paneli düzenleyen.
  if ('invoice_id' in out) out[company ? 'recipient_org_id' : 'issuer_org_id'] = orgId;
  return out;
}

/**
 * Bekletilen istekler (WEB-199): `PUT /__fixtures/hold/<anahtar>?path=<parça>` sonrası adresinde ya da çerezinde anahtar
 * geçen ve yolu parçayı içeren istek, `DELETE` gelene dek yanıtsız kalır ("Go yavaş" hâli, süre tahmini yok). Sıraya
 * girmeden beklenir: başka testlerin istekleri durmaz. `GET` beklemeye giren istek sayısını verir (WEB-226).
 */
const holds = new Map<
  string,
  { path: string; waiting: number; released: Promise<void>; release: () => void }
>();

/**
 * Biten oturumlar (WEB-208): `PUT /__fixtures/end-session/<anahtar>` sonrası çerezinde anahtar geçen istek 401 alır
 * (Go çerezi yeniledi ya da oturumu kapattı).
 */
const ended = new Set<string>();

function controlEndedSession(request: Request): boolean {
  const key = /^\/__fixtures\/end-session\/([\w-]+)$/.exec(new URL(request.url).pathname)?.[1];
  if (key) ended.add(key);
  return Boolean(key);
}

const sessionEnded = (request: Request) => {
  const cookie = request.headers.get('cookie') ?? '';
  return [...ended].some((key) => cookie.includes(key));
};

const UNAUTHENTICATED = {
  status: 401,
  headers: new Headers({ 'content-type': 'application/problem+json' }),
  body: JSON.stringify({
    type: 'urn:koro:problem:unauthenticated',
    title: 'Unauthenticated',
    status: 401,
    code: 'unauthenticated',
  }),
};

const HOLD_PATH = /^\/__fixtures\/hold\/([\w-]+)$/;

/** `GET /__fixtures/hold/<anahtar>` değilse `undefined`. */
function heldCount(request: Request): number | undefined {
  const key = HOLD_PATH.exec(new URL(request.url).pathname)?.[1];
  return key && request.method === 'GET' ? (holds.get(key)?.waiting ?? 0) : undefined;
}

function controlHold(request: Request): boolean {
  const url = new URL(request.url);
  const key = HOLD_PATH.exec(url.pathname)?.[1];
  if (!key) return false;
  holds.get(key)?.release();
  holds.delete(key);
  if (request.method === 'PUT') {
    const { promise, resolve } = Promise.withResolvers<void>();
    holds.set(key, {
      path: url.searchParams.get('path') ?? '',
      waiting: 0,
      released: promise,
      release: resolve,
    });
  }
  return true;
}

async function waitWhileHeld(request: Request) {
  const url = new URL(request.url);
  const cookie = request.headers.get('cookie') ?? '';
  for (const [key, hold] of holds) {
    if ((url.search.includes(key) || cookie.includes(key)) && url.pathname.includes(hold.path)) {
      hold.waiting += 1;
      await hold.released;
    }
  }
}

let queue: Promise<unknown> = Promise.resolve();

/** Tek isteğin yanıtı (sıralı; faker tohumu isteğe bağlı). Eşleşmeyen istek 404 problem+json. */
export function respond(
  request: Request,
  { stateless = false }: { stateless?: boolean } = {},
): Promise<{ status: number; headers: Headers; body: string }> {
  const run = async () => {
    const url = new URL(request.url);
    if (stateless) {
      const reset = new URL(INQUIRIES_RESET_PATH, url);
      await getResponse(fixtureHandlers, new Request(reset, { method: 'POST' }));
    }
    faker.seed(seedFor(`${request.method} ${url.pathname}${url.search}`));
    // Sabit veri önce; yalnız üretilmiş yanıt yoldaki org'a uyarlanır (`adoptOrg`).
    const fixed = await getResponse(fixtureHandlers, request.clone());
    const response = fixed ?? (await getResponse(generatedHandlers, request));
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
    // Elle yazılmış tam liste (`RAW_HEADER`): dört öğeye kısaltılmaz.
    const raw = response.headers.has(RAW_HEADER);
    const json = type.includes('json') && text && !raw ? sanitize(JSON.parse(text)) : undefined;
    const body =
      json === undefined ? text : JSON.stringify(fixed ? json : adoptOrg(json, url.pathname));
    return { status: response.status, headers: response.headers, body };
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

/**
 * `transform`: başarılı JSON yanıtının son hâli (WEB-206 uzun adlar). `stateless`: talepler her istekten önce başa alınır;
 * ayrıntısını açmak talebi listede "okundu" yapar, yanıt yoksa önceki isteklere bağlı kalır.
 */
export function startMockApi(
  port: number,
  { transform, stateless }: { transform?: (body: unknown) => unknown; stateless?: boolean } = {},
): Promise<Server> {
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
      const held = heldCount(request);
      if (held !== undefined) {
        res.writeHead(200, { 'content-type': 'application/json' }).end(String(held));
        return;
      }
      if (controlHold(request) || controlEndedSession(request)) {
        res.writeHead(204).end();
        return;
      }
      waitWhileHeld(request)
        .then(() => (sessionEnded(request) ? UNAUTHENTICATED : respond(request, { stateless })))
        .then(({ status, headers, body: out }) => {
          headers.delete('content-length');
          headers.delete('content-encoding');
          res.writeHead(status, Object.fromEntries(headers));
          const json = status < 400 && out && headers.get('content-type')?.includes('json');
          res.end(transform && json ? JSON.stringify(transform(JSON.parse(out))) : out);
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
