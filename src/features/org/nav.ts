import { type OrgPanelPaths, type PanelKind, universityPanelPaths } from '@/lib/routes';

import { showsManagement } from './roles';

/**
 * Org panelinin gezinmesi, org türüne göre (saf; birim testli). Şirket/üniversite panelleri kendi listelerini ekler;
 * listesi olmayan tür yalnız genel bakışı gösterir. Görünürlük `showsManagement` ipucudur (yetki Go'da).
 */
export type OrgNavKey =
  | 'overview'
  | 'profile'
  | 'members'
  | 'invitations'
  | 'events'
  | 'importedEvents'
  | 'audit'
  | ClubCommunicationNavKey
  | SellerNavKey
  | UniversityNavKey
  | CompanyNavKey;

/** Kulübün iletişim öğeleri (WEB-011); şirkette de (segmentler WEB-046, duyurular/dağıtımlar WEB-052). */
type ClubCommunicationNavKey = 'posts' | 'dispatches' | 'segments';

/** Satıcı org'un ticaret öğeleri (WEB-012). */
type SellerNavKey = 'offerings' | 'sales' | 'payments' | 'invoices' | 'legalParties';

/** Üniversite paneline özgü öğeler (WEB-014). */
type UniversityNavKey = 'offeringApprovals' | 'clubClaims' | 'clubs';

/** Şirket paneline özgü öğeler (WEB-013); teklif, fatura, yasal bilgiler ticaret öğeleriyle ortak. */
type CompanyNavKey =
  | 'cart'
  | 'orders'
  | 'refundRequests'
  | 'entitlements'
  | 'discovery'
  | 'students'
  | 'contactRequests'
  | 'conversations';

const HREF: Record<OrgNavKey, (paths: OrgPanelPaths) => string> = {
  overview: (p) => p.home,
  profile: (p) => p.profile,
  members: (p) => p.members,
  invitations: (p) => p.invitations,
  events: (p) => p.events,
  importedEvents: (p) => p.importedEvents,
  posts: (p) => p.posts,
  dispatches: (p) => p.dispatches,
  segments: (p) => p.segments,
  audit: (p) => p.audit,
  offeringApprovals: (p) => universityPanelPaths(p.home).offeringApprovals,
  clubClaims: (p) => universityPanelPaths(p.home).clubClaims,
  clubs: (p) => universityPanelPaths(p.home).clubs,
  offerings: (p) => p.offerings,
  sales: (p) => p.sales,
  payments: (p) => p.payments,
  invoices: (p) => p.invoices,
  legalParties: (p) => p.legalParties,
  cart: (p) => p.company.cart,
  orders: (p) => p.company.orders,
  refundRequests: (p) => p.company.refundRequests,
  entitlements: (p) => p.company.entitlements,
  discovery: (p) => p.company.discovery,
  students: (p) => p.company.students,
  contactRequests: (p) => p.company.contactRequests,
  conversations: (p) => p.company.conversations,
};

/** Satıcı org'un ticaret menüsü (WEB-012; 03 §5.13–5.18 `cla`/`uni` S hücreleri; üniversite paneli de kullanır). */
export const SELLER_NAV = [
  'offerings',
  'sales',
  'payments',
  'invoices',
  'legalParties',
] as const satisfies readonly SellerNavKey[];

const ORG_NAV: Partial<Record<PanelKind, readonly OrgNavKey[]>> = {
  // Etkinlik önerileri (WEB-092, BE-210): resmî sayfalardan toplanan etkinlikler (03 §5.25 `ingest.suggestion.*` cla).
  club: [
    'overview',
    'profile',
    'members',
    'invitations',
    'events',
    'importedEvents',
    'posts',
    'dispatches',
    'segments',
    ...SELLER_NAV,
    'audit',
  ],
  // Davetler yok: üniversite rolleri yalnız platform yöneticisince verilir (03 k5); sayfa genel bakıştan açılır.
  // Satıcı ticareti (WEB-031): üniversite kulüp gibi satıcıdır (03 §5.13–5.18 `uni` S hücreleri).
  university: [
    'overview',
    'profile',
    'members',
    'offeringApprovals',
    'clubClaims',
    'clubs',
    ...SELLER_NAV,
    'audit',
  ],
  // Alıcı şirket (WEB-013): katalog (`offerings` = satıştaki teklifler), sepet (WEB-023), siparişler, iade talepleri
  // (WEB-024; işe alım da görür, yalnız yönetici açar), haklar, faturalar, fatura bilgileri. Segmentler (WEB-046):
  // şirketin kayıtlı kitleleri (işe alım da yönetir; 03 §5.8 `cmm` S).
  company: [
    'overview',
    'profile',
    'members',
    'invitations',
    'offerings',
    'cart',
    'orders',
    'refundRequests',
    'entitlements',
    'invoices',
    'legalParties',
    'discovery',
    'students',
    'contactRequests',
    'conversations',
    'segments',
    // Duyurular ve dağıtımlar (WEB-052): gönderi, hedefli gönderi, bildirim (03 §5.7–5.8 `cmm`/`cma` S).
    'posts',
    'dispatches',
    'audit',
  ],
};

/**
 * Rolün göremeyeceği öğeler (ipucu; Go yine denetler). Kariyer merkezi (`career_staff`) üniversite temsilcisinin
 * yetkilerini **k-cs hariç** taşır (03 §5.0): profil, üyeler, teklif onayı, sahiplik talepleri, denetim kaydı yok;
 * ticarette teklifleri ve satışları görür, ödemeler/faturalar/yasal bilgiler yok (`sellerManagerHint`, WEB-031).
 */
const HIDDEN_FOR_ROLE: Partial<Record<string, readonly OrgNavKey[]>> = {
  career_staff: [
    'profile',
    'members',
    'offeringApprovals',
    'clubClaims',
    'payments',
    'invoices',
    'legalParties',
    'audit',
  ],
  // Şirkette işe alım (cmm) denetim kaydını göremez (03 §5.21: yalnız şirket yöneticisi/sahibi; WEB-013) ve satın
  // alamaz (sepet yalnız şirket yöneticisinde; `companyAdminHint`, WEB-023).
  recruiter: ['cart', 'audit'],
};

export function orgNavItems(
  kind: PanelKind,
  role: string | undefined,
  paths: OrgPanelPaths,
): { key: OrgNavKey; href: string }[] {
  const keys = ORG_NAV[kind] ?? ['overview'];
  const management = showsManagement(kind, role);
  return keys
    .filter((key) => key === 'overview' || management)
    .filter((key) => !(role && HIDDEN_FOR_ROLE[role]?.includes(key)))
    .map((key) => ({ key, href: HREF[key](paths) }));
}
