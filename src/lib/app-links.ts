import { clubPath } from '@/features/public/paths';
import {
  type LinkAudience,
  linkPathCatalog,
  type LinkPathPattern,
} from '@/lib/api/generated/link-paths';

import {
  ACCESS_GRANTS_PATH,
  CLUB_CLAIMS_PATH,
  contactRequestPath,
  EDU_VERIFICATION_PATH,
  FEED_PATH,
  myRegistrationPath,
  orgPanelPaths,
  type OrgPanelPaths,
  type PanelKind,
  SECURITY_PATH,
  TERMS_PATH,
  universityPanelPaths,
} from './routes';

/**
 * Go'nun istemciden bağımsız uygulama yolları (bildirim `link_path`'i, e-posta bağlantıları; BE-122) → web'in Türkçe
 * rotaları. Katalog sözleşmeden üretilir (`x-koro-link-paths` → `linkPathCatalog`, `scripts/gen-contract.mjs`);
 * **eşleme tek tablo** (`WEB_ROUTES`): kataloğa yeni biçim gelince tip denetimi burada karar ister.
 *
 * - Hedef `null`: web'de o ekran yok (org/yönetim panelleri, sipariş, fatura): bildirim bağlantısız gösterilir,
 *   e-posta yolu yönlendirilmez (404).
 * - Parametreler Go'nun kuralıyla doğrulanır (`{<ad>_id}` UUID, `{club_slug}` org slug'ı, `{order_no}` sipariş no);
 *   başka hiçbir şey eşleşmez (açık yönlendirme yok, yol çıkışı yok).
 * - Eski biçim `/clubs/{club_org_id}` (BE-122 öncesi) yalnız kulüp kimliğiyle gelir: slug `getClub` ile bulunur
 *   (`LEGACY_CLUB_PATTERN`, `features/notifications/link.ts`); eşzamanlı yönlendirmede (proxy) yoktur.
 * - Org biçimleri hep `/orgs/{org_id}/…` (BE-127): yolda org türü yok, panel kökü türden (`orgPanelPaths`). Tür
 *   okurun üyeliklerinden gelir (`getMe.memberships[].org_kind`; `RouteContext.orgKind`); türü bilinmeyen org ya da
 *   o türün panelinde karşılığı olmayan sayfa bağlantı olmaz. Proxy'nin eşzamanlı yönlendirmesinde tür yoktur:
 *   org yolları orada yönlenmez (404).
 */
type Params = Readonly<Record<string, string>>;

/** Eşlemenin istek bağlamı: org türü (okurun üyeliklerinden; yoksa `undefined`). */
export type RouteContext = { orgKind?: (orgId: string) => PanelKind | undefined };
type WebRoute = ((p: Params, ctx: RouteContext) => string | undefined) | null;

type OrgPage = (paths: OrgPanelPaths, p: Params) => string;

/** Org yolu: türün panelinde karşılığı olan sayfa (`pages[kind]`); tür bilinmiyorsa ya da sayfa yoksa bağlantı yok. */
function orgRoute(pages: Partial<Record<PanelKind, OrgPage>>): WebRoute {
  return (p, ctx) => {
    const orgId = p.org_id!;
    const kind = ctx.orgKind?.(orgId);
    const page = kind ? pages[kind] : undefined;
    return kind && page ? page(orgPanelPaths(kind, orgId), p) : undefined;
  };
}

export const LEGACY_CLUB_PATTERN = '/clubs/{club_org_id}' satisfies LinkPathPattern;

const WEB_ROUTES = {
  // Alıcının kendi ekranları.
  '/me/access-grants': () => ACCESS_GRANTS_PATH,
  '/me/club-claims': () => CLUB_CLAIMS_PATH,
  '/me/contact-requests/{contact_request_id}': (p) => contactRequestPath(p.contact_request_id!),
  '/me/registrations/{registration_id}': (p) => myRegistrationPath(p.registration_id!),
  '/me/security-events': () => SECURITY_PATH,
  '/me/terms': () => TERMS_PATH,
  '/me/student-verification': () => EDU_VERIFICATION_PATH,
  '/orders/{order_id}': null,
  '/orders/{order_id}/payment-instructions': null,
  '/invoices/{invoice_id}': null,
  // Gönderi ayrıntı sayfası yok: duyuru akışı (gönderi orada).
  '/posts/{post_id}': () => FEED_PATH,
  '/clubs/by-slug/{club_slug}': (p) => clubPath(p.club_slug!),
  [LEGACY_CLUB_PATTERN]: null,
  // Organizasyon panelleri (WEB-010..014): panel türü okurun üyeliğinden.
  '/orgs/{org_id}/events/{event_id}/registrations/{registration_id}': orgRoute({
    club: (o, p) => o.event(p.event_id!).registration(p.registration_id!),
  }),
  '/orgs/{org_id}/sales': orgRoute({ club: (o) => o.sales }),
  '/orgs/{org_id}/payouts/{payout_id}': orgRoute({ club: (o, p) => o.payout(p.payout_id!) }),
  '/orgs/{org_id}/offerings': orgRoute({ club: (o) => o.offerings }),
  '/orgs/{org_id}/offering-approvals': orgRoute({
    university: (o) => universityPanelPaths(o.home).offeringApprovals,
  }),
  '/orgs/{org_id}/posts': orgRoute({ club: (o) => o.posts }),
  '/orgs/{org_id}/payees/{payee_id}': orgRoute({ club: (o, p) => o.payee(p.payee_id!) }),
  '/orgs/{org_id}/contact-requests/{contact_request_id}': orgRoute({
    company: (o, p) => o.company.contactRequest(p.contact_request_id!),
  }),
  // İade talepleri (BE-132, WEB-024): alıcı şirketin ve satıcı kulübün ekranları (üniversitenin satış paneli yok).
  '/orgs/{org_id}/refund-requests/{refund_request_id}': orgRoute({
    company: (o, p) => o.company.refundRequest(p.refund_request_id!),
  }),
  '/orgs/{org_id}/sales/refund-requests/{refund_request_id}': orgRoute({
    club: (o, p) => o.salesRefundRequest(p.refund_request_id!),
  }),
  // Eski kayıt biçimi (BE-127 öncesi): org kimliği yok, panel bulunamaz.
  '/events/{event_id}/registrations/{registration_id}': null,
  // Platform yönetimi: bildirim bağlantıları henüz web'in yönetim sayfalarına eşlenmedi (bağlamsız proxy
  // yönlendirmesi yalnız kişinin kendi ekranları içindir; yönetim eşlemesi ayrı iş).
  '/admin/audit-events': null,
  '/admin/bank-accounts': null,
  '/admin/breaches': null,
  '/admin/clubs/{club_org_id}': null,
  '/admin/club-claims/{claim_id}': null,
  '/admin/collection-accounts': null,
  '/admin/commerce-policies': null,
  '/admin/offerings': null,
  '/admin/orders?order_no={order_no}': null,
  '/admin/platform-roles': null,
  '/admin/payouts/{payout_id}': null,
  '/admin/refunds/{refund_id}': null,
  '/admin/refund-requests/{refund_request_id}': null,
  '/admin/reports/{report_id}': null,
  '/admin/review-queue': null,
  '/admin/incoming-transfers?status=unmatched': null,
} as const satisfies Record<LinkPathPattern, WebRoute>;

/** Go `internal/notify/links.go` parametre ifadeleri (sütun CHECK'leri). */
const PARAM_EXPR: readonly [RegExp, string][] = [
  [/^club_slug$/, '[a-z0-9]+(?:-[a-z0-9]+)*'],
  [/^order_no$/, 'KR[0-9A-HJKMNP-TV-Z]{8}'],
  [/_id$/, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'],
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Katalog biçimi → düzenli ifade + parametre adları. Bilinmeyen parametre → `null` (biçim hiç eşleşmez). */
export function compilePattern(pattern: string): { re: RegExp; names: string[] } | null {
  const names: string[] = [];
  let source = '';
  let last = 0;
  for (const m of pattern.matchAll(/\{([a-z_]+)\}/g)) {
    const name = m[1]!;
    const expr = PARAM_EXPR.find(([test]) => test.test(name))?.[1];
    if (!expr) return null;
    source += `${escape(pattern.slice(last, m.index))}(${expr})`;
    names.push(name);
    last = m.index + m[0].length;
  }
  source += escape(pattern.slice(last));
  return { re: new RegExp(`^${source}$`), names };
}

export type AppLinkMatch = {
  pattern: LinkPathPattern;
  audience: LinkAudience;
  legacy: boolean;
  params: Params;
};

const COMPILED = linkPathCatalog.flatMap((entry) => {
  const compiled = compilePattern(entry.pattern);
  return compiled ? [{ ...entry, ...compiled }] : [];
});

/** Uygulama yolunu katalog biçimine eşler (eski biçimler dahil); biçim dışı → `undefined`. */
export function matchAppLink(path: string | undefined): AppLinkMatch | undefined {
  if (!path || path.length > 512) return undefined;
  for (const { pattern, audience, legacy, re, names } of COMPILED) {
    const m = re.exec(path);
    if (m) {
      const params = Object.fromEntries(names.map((name, i) => [name, m[i + 1]!]));
      return { pattern, audience, legacy, params };
    }
  }
  return undefined;
}

/** Eşleşmenin web rotası (dil öneksiz); web'de karşılığı yoksa `undefined`. */
export function webRouteOf(match: AppLinkMatch, ctx: RouteContext = {}): string | undefined {
  const route: WebRoute = WEB_ROUTES[match.pattern];
  return route ? route(match.params, ctx) : undefined;
}

/** Uygulama yolu → web rotası (eşzamanlı; eski kulüp biçimi hariç, org türü bağlamdan). */
export function appLinkHref(path: string | undefined, ctx: RouteContext = {}): string | undefined {
  const match = matchAppLink(path);
  return match ? webRouteOf(match, ctx) : undefined;
}

/**
 * Proxy yönlendirmesi (T-377): Go'nun e-postada web origin'ine eklediği uygulama yolu (`/me/registrations/<id>` …)
 * → Türkçe rota. Yalnız dil öneksiz, sorgusuz yol; bilinmeyen yol `undefined` (Next 404 verir).
 */
export function appLinkRedirect(pathname: string): string | undefined {
  return appLinkHref(pathname);
}
