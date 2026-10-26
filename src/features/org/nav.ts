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
  | 'audit'
  | ClubCommunicationNavKey
  | SellerNavKey
  | UniversityNavKey;

/** Kulübün iletişim öğeleri (WEB-011). */
type ClubCommunicationNavKey = 'posts' | 'dispatches' | 'segments';

/** Satıcı org'un ticaret öğeleri (WEB-012). */
type SellerNavKey = 'offerings' | 'sales' | 'payments' | 'invoices' | 'legalParties';

/** Üniversite paneline özgü öğeler (WEB-014). */
type UniversityNavKey = 'offeringApprovals' | 'clubClaims' | 'clubs';

const HREF: Record<OrgNavKey, (paths: OrgPanelPaths) => string> = {
  overview: (p) => p.home,
  profile: (p) => p.profile,
  members: (p) => p.members,
  invitations: (p) => p.invitations,
  events: (p) => p.events,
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
  club: [
    'overview',
    'profile',
    'members',
    'invitations',
    'events',
    'posts',
    'dispatches',
    'segments',
    ...SELLER_NAV,
    'audit',
  ],
  // Davetler yok: üniversite rolleri yalnız platform yöneticisince verilir (03 k5); sayfa genel bakıştan açılır.
  university: [
    'overview',
    'profile',
    'members',
    'offeringApprovals',
    'clubClaims',
    'clubs',
    'audit',
  ],
};

/**
 * Rolün göremeyeceği öğeler (ipucu; Go yine denetler). Kariyer merkezi (`career_staff`) üniversite temsilcisinin
 * yetkilerini **k-cs hariç** taşır (03 §5.0): profil, üyeler, teklif onayı, sahiplik talepleri, denetim kaydı yok.
 */
const HIDDEN_FOR_ROLE: Partial<Record<string, readonly OrgNavKey[]>> = {
  career_staff: ['profile', 'members', 'offeringApprovals', 'clubClaims', 'audit'],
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
