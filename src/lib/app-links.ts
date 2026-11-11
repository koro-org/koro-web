import { type AdminAction, canHint } from '@/features/admin/roles';
import { STATUS_PARAM, TAX_ID_REVIEW_PARAM } from '@/features/org/list';
import { clubPath, postPath } from '@/features/public/paths';
import {
  type LinkAudience,
  linkPathCatalog,
  type LinkPathPattern,
} from '@/lib/api/generated/link-paths';

import {
  ACCESS_GRANTS_PATH,
  ADMIN_PATHS,
  CLUB_CLAIMS_PATH,
  contactRequestPath,
  conversationPath,
  EDU_VERIFICATION_PATH,
  isPanelKind,
  myRegistrationPath,
  notificationOpenPath,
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
 * - Hedef `null`: web'de o ekran yok ya da yolda org yok (eski sipariş/fatura/kayıt biçimleri): bildirim bağlantısız
 *   gösterilir, e-posta yolu yönlendirilmez (404).
 * - Parametreler Go'nun kuralıyla doğrulanır (`{<ad>_id}` UUID, `{club_slug}` org slug'ı, `{order_no}` sipariş no);
 *   başka hiçbir şey eşleşmez (açık yönlendirme yok, yol çıkışı yok).
 * - Eski biçim `/clubs/{club_org_id}` (BE-122 öncesi) yalnız kulüp kimliğiyle gelir: slug `getClub` ile bulunur
 *   (`LEGACY_CLUB_PATTERN`, `features/notifications/link.ts`); eşzamanlı yönlendirmede (proxy) yoktur.
 * - Org biçimleri hep `/orgs/{org_id}` ya da `/orgs/{org_id}/…` (BE-127, BE-144): yolda org türü yok, panel kökü türden (`orgPanelPaths`). Tür
 *   okurun üyeliklerinden gelir (`getMe.memberships[].org_kind`; `RouteContext.orgKind`); türü bilinmeyen org ya da
 *   o türün panelinde karşılığı olmayan sayfa bağlantı olmaz. Proxy'nin eşzamanlı yönlendirmesinde tür yoktur:
 *   org yolları oturumlu çözücüye gider (`/bildirim-ac/<yol>`, WEB-061: `getMe.memberships` → panel, olmazsa
 *   `/bildirimler`).
 * - Yönetim biçimleri `/admin/…` (WEB-032) yönetim paneline gider; bağlantı yalnız o ekranın gezinme rolü olan okurda
 *   (`RouteContext.platformRoles` ← `getMe.platform_roles`, gezinme tablosuyla aynı `canHint` ipucu). Rolsüz okurda
 *   bağlantı yok. Proxy rolü bilmez (`ROLES_UNKNOWN`): e-posta yolu yönetim ekranına yönlenir, yetkiyi Go denetler
 *   (rolsüz kişi yönetim sayfasında Go'nun 403'ünü görür; yol adları gizli değildir).
 */
type Params = Readonly<Record<string, string>>;

/** Rolü bilinmeyen bağlam (yalnız proxy): yönetim yolları yönlenir, yetki Go'da. */
export const ROLES_UNKNOWN = 'unknown';

/**
 * Eşlemenin istek bağlamı: org türü (okurun üyeliklerinden) ve platform rolleri (`getMe.platform_roles` ipucu).
 * Rol verilmezse yönetim bağlantısı yok (güvenli varsayılan); `ROLES_UNKNOWN` yalnız proxy içindir.
 */
export type RouteContext = {
  orgKind?: (orgId: string) => PanelKind | undefined;
  platformRoles?: readonly string[] | typeof ROLES_UNKNOWN;
};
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

/** Yönetim yolu: ekranın gezinme rolü (`canHint`) olan okurda ya da rolün bilinmediği proxy'de. */
function adminRoute(action: AdminAction, page: (p: Params) => string): WebRoute {
  return (p, { platformRoles }) =>
    platformRoles === ROLES_UNKNOWN || (platformRoles && canHint(platformRoles, action))
      ? page(p)
      : undefined;
}

/** Her panel türünde aynı sayfa (org ana sayfası, fatura: ticaret ağacı üç panelde ortak). */
function anyPanelRoute(page: OrgPage): WebRoute {
  return orgRoute({ club: page, company: page, university: page });
}

/**
 * Satıcı ticaret sayfası (WEB-029): kulüp ve üniversite panelleri ortak satıcı sayfalarını kullanır (WEB-031), satış,
 * hakediş, teklif, alacaklı ve satılan kalemin iade talebi bildirimi her iki türün paneline gider.
 */
function sellerRoute(page: OrgPage): WebRoute {
  return orgRoute({ club: page, university: page });
}

const FINANCE = ADMIN_PATHS.finance;

export const LEGACY_CLUB_PATTERN = '/clubs/{club_org_id}' satisfies LinkPathPattern;

const WEB_ROUTES = {
  // Alıcının kendi ekranları.
  '/me/access-grants': () => ACCESS_GRANTS_PATH,
  '/me/club-claims': () => CLUB_CLAIMS_PATH,
  '/me/contact-requests/{contact_request_id}': (p) => contactRequestPath(p.contact_request_id!),
  // Konuşmada yeni mesaj (BE-162, WEB-047): bildirim metni sabit, mesaj metni yok.
  '/me/conversations/{conversation_id}': (p) => conversationPath(p.conversation_id!),
  '/me/registrations/{registration_id}': (p) => myRegistrationPath(p.registration_id!),
  '/me/security-events': () => SECURITY_PATH,
  // Güvenlik bildirimleri (BE-205, `identity.security_*`): parola, iki adımlı doğrulama, telefon, oturumlar.
  '/me/security': () => SECURITY_PATH,
  '/me/terms': () => TERMS_PATH,
  '/me/student-verification': () => EDU_VERIFICATION_PATH,
  // Eski sipariş/fatura biçimleri (BE-144 öncesi): org kimliği yok, panel bulunamaz. Güncelleri `/orgs/{org_id}/…`.
  '/orders/{order_id}': null,
  '/orders/{order_id}/payment-instructions': null,
  '/invoices/{invoice_id}': null,
  // Gönderi sayfası (WEB-035): public sayfa; anonim okumada görünmeyen gönderide oturumlu görünüme yönlenir.
  '/posts/{post_id}': (p) => postPath(p.post_id!),
  '/clubs/by-slug/{club_slug}': (p) => clubPath(p.club_slug!),
  [LEGACY_CLUB_PATTERN]: null,
  // Organizasyon panelleri (WEB-010..014): panel türü okurun üyeliğinden.
  // Kuruluş doğrulandı (`orgs.org_verified`, BE-144): panelin ana sayfası.
  '/orgs/{org_id}': anyPanelRoute((o) => o.home),
  // Alıcı sipariş ve ödeme talimatı (`orders.*`, `orders.line_dropped_direct` dahil; BE-144): şirket paneli (WEB-039).
  '/orgs/{org_id}/orders/{order_id}': orgRoute({ company: (o, p) => o.company.order(p.order_id!) }),
  '/orgs/{org_id}/orders/{order_id}/payment-instructions': orgRoute({
    company: (o, p) => o.company.orderPayment(p.order_id!),
  }),
  // Fatura (BE-144): alıcı şirket ve satıcı kulüp/üniversite panellerinin ortak fatura sayfası.
  '/orgs/{org_id}/invoices/{invoice_id}': anyPanelRoute((o, p) => o.invoice(p.invoice_id!)),
  '/orgs/{org_id}/events/{event_id}/registrations/{registration_id}': orgRoute({
    club: (o, p) => o.event(p.event_id!).registration(p.registration_id!),
  }),
  // Satıcı bildirimleri (`orders.sale_line_dropped_direct` dahil): kulüp ve üniversite paneli (WEB-029).
  '/orgs/{org_id}/sales': sellerRoute((o) => o.sales),
  '/orgs/{org_id}/payouts/{payout_id}': sellerRoute((o, p) => o.payout(p.payout_id!)),
  '/orgs/{org_id}/offerings': sellerRoute((o) => o.offerings),
  '/orgs/{org_id}/offering-approvals': orgRoute({
    university: (o) => universityPanelPaths(o.home).offeringApprovals,
  }),
  // Şirketin duyuruları da (WEB-052).
  '/orgs/{org_id}/posts': orgRoute({ club: (o) => o.posts, company: (o) => o.posts }),
  '/orgs/{org_id}/payees/{payee_id}': sellerRoute((o, p) => o.payee(p.payee_id!)),
  '/orgs/{org_id}/contact-requests/{contact_request_id}': orgRoute({
    company: (o, p) => o.company.contactRequest(p.contact_request_id!),
  }),
  '/orgs/{org_id}/conversations/{conversation_id}': orgRoute({
    company: (o, p) => o.company.conversation(p.conversation_id!),
  }),
  // İade talepleri (BE-132, WEB-024): alıcı şirketin ve satıcı kulüp/üniversitenin ekranları.
  '/orgs/{org_id}/refund-requests/{refund_request_id}': orgRoute({
    company: (o, p) => o.company.refundRequest(p.refund_request_id!),
  }),
  '/orgs/{org_id}/sales/refund-requests/{refund_request_id}': sellerRoute((o, p) =>
    o.salesRefundRequest(p.refund_request_id!),
  ),
  // Reddedilen taraf belgesi (BE-159): partinin org'u — alıcı şirket ya da satıcı kulüp/üniversitenin kendi tarafı
  // (yasal taraf sayfası üç panelde ortak ticaret ağacında).
  '/orgs/{org_id}/legal-parties/{party_id}': anyPanelRoute((o, p) => o.legalParty(p.party_id!)),
  // Eski kayıt biçimi (BE-127 öncesi): org kimliği yok, panel bulunamaz.
  '/events/{event_id}/registrations/{registration_id}': null,
  // Platform yönetimi (WEB-032): ekranın gezinme rolüyle (`ADMIN_NAV` ile aynı eylem). Ayrıntı sayfası olmayan
  // kayıt (sahiplik talebi, iade) listesine gider; sipariş numarası sorguya girmez (`ADMIN_PATHS` kuralı) → liste.
  '/admin/audit-events': adminRoute('auditList', () => ADMIN_PATHS.audit),
  '/admin/bank-accounts': adminRoute('bankAccountList', () => FINANCE.bankAccounts),
  '/admin/breaches': adminRoute('breachManage', () => ADMIN_PATHS.breaches),
  '/admin/clubs/{club_org_id}': adminRoute('orgList', (p) => ADMIN_PATHS.org(p.club_org_id!)),
  '/admin/club-claims/{claim_id}': adminRoute('claimList', () => ADMIN_PATHS.clubClaims),
  '/admin/collection-accounts': adminRoute(
    'collectionAccountList',
    () => FINANCE.collectionAccounts,
  ),
  '/admin/commerce-policies': adminRoute('policyManage', () => ADMIN_PATHS.commercePolicies),
  '/admin/offerings': adminRoute('offeringDecide', () => ADMIN_PATHS.offerings),
  // Fatura ayrıntı sayfası yok → finans fatura listesi (BE-144).
  '/admin/invoices/{invoice_id}': adminRoute('invoiceList', () => FINANCE.invoices),
  // Reddedilen mali kanıt (BE-159): havale/iade dekontu → havale, doğrudan ödeme kanıtı → ödeme, taraf belgesi → taraf.
  '/admin/incoming-transfers/{transfer_id}': adminRoute('transferList', (p) =>
    FINANCE.transfer(p.transfer_id!),
  ),
  '/admin/payments/{payment_id}': adminRoute('paymentList', (p) => FINANCE.payment(p.payment_id!)),
  '/admin/legal-parties/{party_id}': adminRoute('legalPartyManage', (p) =>
    FINANCE.legalParty(p.party_id!),
  ),
  // Kuruluş incelemesi istendi (`orgs.review_requested`, BE-144): incelemede bekleyen kuruluşlar.
  '/admin/orgs?status=pending_review': adminRoute(
    'orgList',
    () => `${ADMIN_PATHS.orgs}?${STATUS_PARAM}=pending_review`,
  ),
  // Vergi kimliği incelemesi istendi (`orgs.tax_id_review_requested`, BE-206): karar bekleyen şirketler (WEB-091).
  '/admin/orgs?tax_id_review=true': adminRoute(
    'orgList',
    () => `${ADMIN_PATHS.orgs}?${TAX_ID_REVIEW_PARAM}=1`,
  ),
  '/admin/orders?order_no={order_no}': adminRoute('orderList', () => FINANCE.orders),
  '/admin/platform-roles': adminRoute('roleList', () => ADMIN_PATHS.platformRoles),
  '/admin/payouts/{payout_id}': adminRoute('payoutList', (p) => FINANCE.payout(p.payout_id!)),
  '/admin/refunds/{refund_id}': adminRoute('refundList', () => FINANCE.refunds),
  '/admin/refund-requests/{refund_request_id}': adminRoute('refundRequestList', (p) =>
    FINANCE.refundRequest(p.refund_request_id!),
  ),
  '/admin/reports/{report_id}': adminRoute('moderation', (p) => ADMIN_PATHS.report(p.report_id!)),
  '/admin/review-queue': adminRoute('moderation', () => ADMIN_PATHS.reviewQueue),
  '/admin/incoming-transfers?status=unmatched': adminRoute(
    'transferList',
    () => `${FINANCE.transfers}?${STATUS_PARAM}=unmatched`,
  ),
} as const satisfies Record<LinkPathPattern, WebRoute>;

/** Org'lu katalog biçimleri (`/orgs/{org_id}[/…]`). */
type OrgLinkPattern = Extract<LinkPathPattern, `/orgs/${string}`>;

/** Yönetim karşılığı: ekranın gezinme eylemi (`canHint`) + yol; `null` = yönetimde ayrı ekran yok → org'un yönetim sayfası. */
type AdminOrgRoute = { action: AdminAction; page: (p: Params) => string } | null;

/**
 * Org yollarının **yönetim** karşılığı (WEB-065): okur o org'un üyesi değil ama platform ekibindense (`orgList` ipucu)
 * çözücü org türünü yönetimin okuduğu uçtan (`getOrg`; platform ekibi inceleme bekleyen/kapalı org'u da görür) alır ve
 * buraya yönlendirir. Tablo tam olmak zorunda (kataloğa yeni org biçimi gelince tip denetimi karar ister). Kişisel
 * veri ekranları (kayıt, iletişim talebi, konuşma) ve yönetimde karşılığı olmayan sayfalar `null`.
 */
const ADMIN_ORG_ROUTES = {
  '/orgs/{org_id}': null,
  '/orgs/{org_id}/orders/{order_id}': {
    action: 'orderList',
    page: (p) => FINANCE.order(p.order_id!),
  },
  '/orgs/{org_id}/orders/{order_id}/payment-instructions': {
    action: 'orderList',
    page: (p) => FINANCE.order(p.order_id!),
  },
  // Fatura ayrıntı sayfası yok → finans fatura listesi (yönetim biçimi `/admin/invoices/{id}` ile aynı).
  '/orgs/{org_id}/invoices/{invoice_id}': { action: 'invoiceList', page: () => FINANCE.invoices },
  '/orgs/{org_id}/events/{event_id}/registrations/{registration_id}': null,
  '/orgs/{org_id}/sales': { action: 'payeeManage', page: (p) => FINANCE.org(p.org_id!) },
  '/orgs/{org_id}/payouts/{payout_id}': {
    action: 'payoutList',
    page: (p) => FINANCE.payout(p.payout_id!),
  },
  '/orgs/{org_id}/offerings': { action: 'offeringDecide', page: () => ADMIN_PATHS.offerings },
  '/orgs/{org_id}/offering-approvals': null,
  '/orgs/{org_id}/posts': null,
  '/orgs/{org_id}/payees/{payee_id}': {
    action: 'payeeManage',
    page: (p) => FINANCE.payee(p.org_id!, p.payee_id!),
  },
  '/orgs/{org_id}/contact-requests/{contact_request_id}': null,
  '/orgs/{org_id}/conversations/{conversation_id}': null,
  '/orgs/{org_id}/refund-requests/{refund_request_id}': {
    action: 'refundRequestList',
    page: (p) => FINANCE.refundRequest(p.refund_request_id!),
  },
  '/orgs/{org_id}/sales/refund-requests/{refund_request_id}': {
    action: 'refundRequestList',
    page: (p) => FINANCE.refundRequest(p.refund_request_id!),
  },
  '/orgs/{org_id}/legal-parties/{party_id}': {
    action: 'legalPartyManage',
    page: (p) => FINANCE.legalParty(p.party_id!),
  },
} as const satisfies Record<OrgLinkPattern, AdminOrgRoute>;

/** Çözücünün org türünü yönetim ucundan sorabileceği okur (platform ekibi; yönetimin kuruluş ekranı ipucu). */
export function readsOrgAsAdmin(platformRoles: readonly string[]): boolean {
  return canHint(platformRoles, 'orgList');
}

/**
 * Org yolunun yönetim karşılığı (dil öneksiz; WEB-065). `kind` = yönetimin okuduğu org türü (`getOrg.kind`). Biçim o
 * türün panelinde karşılıksızsa (ör. kulübün alıcı siparişi), ekranın gezinme rolü yoksa ya da yönetimde ayrı ekran
 * yoksa org'un yönetim sayfası. Org biçimi değilse ya da okur platform ekibinden değilse `undefined`.
 */
export function adminOrgRouteOf(
  match: AppLinkMatch,
  kind: string,
  platformRoles: readonly string[],
): string | undefined {
  const orgId = match.params.org_id;
  if (!orgId || !needsOrgKind(match) || !readsOrgAsAdmin(platformRoles)) return undefined;
  const orgPage = ADMIN_PATHS.org(orgId);
  const panelKind = isPanelKind(kind) ? kind : undefined;
  if (!panelKind || !webRouteOf(match, { orgKind: () => panelKind })) return orgPage;
  const route: AdminOrgRoute = ADMIN_ORG_ROUTES[match.pattern as OrgLinkPattern];
  return route && canHint(platformRoles, route.action) ? route.page(match.params) : orgPage;
}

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

/**
 * Org türü isteyen biçim (`/orgs/{org_id}[/…]` ve web'de karşılığı var): eşzamanlı yönlendirmede (proxy) tür
 * bilinmez, oturumlu çözücü (`/bildirim-ac`, WEB-061) okurun üyeliğinden bulur.
 */
export function needsOrgKind(match: AppLinkMatch): boolean {
  return match.params.org_id !== undefined && WEB_ROUTES[match.pattern] !== null;
}

/** Uygulama yolu → web rotası (eşzamanlı; eski kulüp biçimi hariç, org türü bağlamdan). */
export function appLinkHref(path: string | undefined, ctx: RouteContext = {}): string | undefined {
  const match = matchAppLink(path);
  return match ? webRouteOf(match, ctx) : undefined;
}

/**
 * Proxy yönlendirmesi (T-377): Go'nun e-postada web origin'ine eklediği uygulama yolu (`/me/registrations/<id>` …)
 * → Türkçe rota (sorgu içerebilir: `?durum=unmatched`). Dil öneksiz yol; önce sorgusuz yol (gelen sorgu atılır),
 * eşleşmezse yol + sorgu (katalogdaki sorgulu yönetim biçimleri, birebir). Rol bilinmez (`ROLES_UNKNOWN`): yönetim
 * yolları yönetim ekranına gider, yetki Go'da. Org türü bilinmez: org yolları oturumlu çözücüye (`/bildirim-ac/<yol>`,
 * WEB-061; sorgu atılır). Bilinmeyen yol `undefined` (Next 404 verir).
 */
export function appLinkRedirect(pathname: string, search = ''): string | undefined {
  const ctx: RouteContext = { platformRoles: ROLES_UNKNOWN };
  const match = matchAppLink(pathname);
  if (match && needsOrgKind(match)) return notificationOpenPath(pathname);
  return (
    (match ? webRouteOf(match, ctx) : undefined) ??
    (search ? appLinkHref(pathname + search, ctx) : undefined)
  );
}
