import type { PanelIconName } from '@/components/shell/panel-icons';
import { type OrgPanelPaths, type PanelKind, universityPanelPaths } from '@/lib/routes';

import { STATUS_PARAM } from './list';
import { sellerManagerHint, showsManagement, universityPlatformHint } from './roles';

/**
 * Kurum panelinin menüsü (07 §3.3; WEB-096): org türüne göre **öğe** (yan menü satırı) ve öğenin **sekmeleri** (Faz A:
 * var olan rotalar sekme şeridinde toplanır, rota değişmez). Saf; birim testli. Görünürlük ipucudur (yetki Go'da):
 * - Yönetim rolü taşımayan üye yalnız Ana sayfa'yı görür (`showsManagement`).
 * - `HIDDEN_FOR_ROLE` sekme düzeyinde çalışır: sekmesi kalmayan öğe düşer, öğenin adresi ilk görünen sekmedir.
 * - Ticaret kapalı satıcıda (kulüp, üniversite) Sponsorluk ve Finans görünmez (Q-91; `commerce`).
 * - Kurumlar arası yazışma (WEB-189; `inquiries`) kapalıyken "Talepler" ve Mesajlar'ın "Kulüpler" sekmesi yoktur; açıkken
 *   ticaretten bağımsızdır.
 */

/** Sekme = bir sayfa (rota). Etiketi `org.nav.tabs.<anahtar>`. */
export type OrgNavTabKey =
  | 'overview'
  | 'results'
  | 'events'
  | 'companyCalendar'
  | 'pipeline'
  | 'importedEvents'
  | 'members'
  | 'pendingMembers'
  | 'invitations'
  | 'team'
  | 'posts'
  | 'companyPosts'
  | 'segments'
  | 'packages'
  | 'sales'
  | 'salesRefunds'
  | 'payments'
  | 'payouts'
  | 'invoices'
  | 'legalParties'
  | 'clubProfile'
  | 'companyProfile'
  | 'profile'
  | 'audit'
  | 'catalog'
  | 'orders'
  | 'entitlements'
  | 'refundRequests'
  | 'discovery'
  | 'students'
  | 'contactRequests'
  | 'conversations'
  | 'clubInquiries'
  | 'receivedInquiries'
  | 'offeringApprovals'
  | 'clubClaims'
  | 'clubs';

/** Menü öğesi. Etiketi `org.nav.items.<anahtar>`. */
export type OrgNavItemKey =
  | 'home'
  | 'results'
  | 'events'
  | 'members'
  | 'posts'
  | 'sponsorship'
  | 'finance'
  | 'discovery'
  | 'messages'
  | 'inquiries'
  | 'approvals'
  | 'clubs'
  | 'settings';

const TAB_HREF: Record<OrgNavTabKey, (p: OrgPanelPaths) => string> = {
  overview: (p) => p.home,
  results: (p) => p.results,
  events: (p) => p.events,
  companyCalendar: (p) => p.company.calendar,
  pipeline: (p) => p.company.pipeline,
  importedEvents: (p) => p.importedEvents,
  members: (p) => p.members,
  // Bekleyen katılma talepleri: üye listesinin Go durum süzgeci (kişisel veri değil).
  pendingMembers: (p) => `${p.members}?${STATUS_PARAM}=pending`,
  invitations: (p) => p.invitations,
  team: (p) => p.members,
  posts: (p) => p.posts,
  companyPosts: (p) => p.posts,
  segments: (p) => p.segments,
  packages: (p) => p.offerings,
  sales: (p) => p.sales,
  salesRefunds: (p) => p.salesRefundRequests,
  payments: (p) => p.payments,
  payouts: (p) => p.payouts,
  invoices: (p) => p.invoices,
  legalParties: (p) => p.legalParties,
  clubProfile: (p) => p.profile,
  companyProfile: (p) => p.profile,
  profile: (p) => p.profile,
  audit: (p) => p.audit,
  catalog: (p) => p.offerings,
  orders: (p) => p.company.orders,
  entitlements: (p) => p.company.entitlements,
  refundRequests: (p) => p.company.refundRequests,
  discovery: (p) => p.company.discovery,
  students: (p) => p.company.students,
  contactRequests: (p) => p.company.contactRequests,
  conversations: (p) => p.company.conversations,
  clubInquiries: (p) => p.company.clubInquiries,
  receivedInquiries: (p) => p.receivedInquiries,
  offeringApprovals: (p) => universityPanelPaths(p.home).offeringApprovals,
  clubClaims: (p) => universityPanelPaths(p.home).clubClaims,
  clubs: (p) => universityPanelPaths(p.home).clubs,
};

/** Sekmenin ikinci görünümü (ayrı rota, aynı başlık ve şerit): Haklar | Kullanım. */
const TAB_VIEWS: Partial<Record<OrgNavTabKey, (p: OrgPanelPaths) => readonly string[]>> = {
  entitlements: (p) => [p.company.usages],
};

/** Yalnız kurumlar arası yazışma açıkken görünen sekmeler (WEB-189; Go `getClubInquiryStatus`). */
const INQUIRY_TABS: readonly OrgNavTabKey[] = ['clubInquiries', 'receivedInquiries'];

/**
 * Bölünmüş görünümlü sekmeler (solda liste, sağda kayıt): kaydın sayfası da sekmenin sayfasıdır, başlık ve şerit
 * liste ile kayıt arasında yerinde kalır.
 */
const SPLIT_TABS: readonly OrgNavTabKey[] = ['conversations', 'clubInquiries'];

/** Menüde ve sekmelerde olmayan sayfa: şirketin sepeti (üst çubuktaki simgeden açılır). */
export type OrgNavPageKey = 'cart';

const PAGE_HREF: Record<OrgNavPageKey, (p: OrgPanelPaths) => string> = {
  cart: (p) => p.company.cart,
};

type ItemDef = {
  key: OrgNavItemKey;
  icon: PanelIconName;
  tabs: readonly OrgNavTabKey[];
  /** Sekmesi olmayan sayfalar (sepet): üst çubukta konum, menüde etkin öğe. */
  pages?: readonly OrgNavPageKey[];
  /** Bölüm şeridi çizilmeyen alt sayfalar (oluşturma formu, kendi çerçevesi olan kayıt; `PanelNavItem`). */
  standalone?: (p: OrgPanelPaths) => readonly string[];
  /** Satıcı ticareti: ticaret kapalıyken öğe görünmez (Q-91). */
  commerce?: true;
};

/** Şirketlerden gelen iş birliği talepleri (kulüp ve üniversite; WEB-189). Ticaretten bağımsız. */
const INQUIRIES: ItemDef = { key: 'inquiries', icon: 'inbox', tabs: ['receivedInquiries'] };

type KindNav = { items: readonly ItemDef[]; footer: readonly ItemDef[] };

const HOME: ItemDef = { key: 'home', icon: 'house', tabs: ['overview'] };
const RESULTS: ItemDef = { key: 'results', icon: 'chartColumn', tabs: ['results'] };
const SELLER_SPONSORSHIP: ItemDef = {
  key: 'sponsorship',
  icon: 'handshake',
  tabs: ['packages', 'sales', 'salesRefunds'],
  standalone: (p) => [p.newOffering],
  commerce: true,
};
const SELLER_FINANCE: ItemDef = {
  key: 'finance',
  icon: 'wallet',
  tabs: ['payments', 'payouts', 'invoices', 'legalParties'],
  commerce: true,
};

/** 07 §3.3'teki üç tablo. Sırası menünün sırasıdır; Ayarlar altta (`footer`). */
const ORG_NAV: Record<PanelKind, KindNav> = {
  // Kulüp: 7 öğe + Ayarlar (Sonuçlar WEB-197); ticaret kapalıyken 5 + Ayarlar. Duyurular'ın sekmeleri şirketle aynı
  // (v1.2, WEB-196).
  club: {
    items: [
      HOME,
      {
        key: 'events',
        icon: 'calendar',
        tabs: ['events', 'importedEvents'],
        // Etkinlik yönetiminin kendi başlığı ve sekmeleri var (`etkinlikler/[etkinlik]/layout.tsx`).
        standalone: (p) => [p.events],
      },
      RESULTS,
      { key: 'members', icon: 'users', tabs: ['members', 'pendingMembers', 'invitations'] },
      {
        key: 'posts',
        icon: 'megaphone',
        tabs: ['posts', 'segments'],
        standalone: (p) => [p.newPost, p.newTargetedPost],
      },
      INQUIRIES,
      SELLER_SPONSORSHIP,
      SELLER_FINANCE,
    ],
    footer: [{ key: 'settings', icon: 'settings', tabs: ['clubProfile', 'audit'] }],
  },
  // Şirket (alıcı): 8 öğe + Ayarlar (WEB-113, Q-99: prototip P2 menüsü). Sepet menüde değil, üst çubukta simge
  // (`OrgShell`). Duyurular ve Keşif sekmelerinin yolları öğenin yolunun altında (`orgPanelPaths`). Sekmeler
  // koro-design v1.2 (WEB-166): Duyurular yalnız Gönderiler · Kitleler ("Duyuru yaz" başlık düğmesi ve ⌘K eylemi;
  // Gönderimler sayfası kalktı, eski adres Gönderiler'e döner; kulüpte de öyle, WEB-196), Keşif Profiller ·
  // İletişim talepleri · Erişim verenler.
  company: {
    items: [
      HOME,
      // Etkinlik takvimi (WEB-186; tasarım `sirket-takvim-takip` §6.1 A): Düz 8 → 9, işe alım da görür. İzlenenler sekmesi
      // WEB-187'de eklenir (BE-286 sözleşmesi); o zamana dek tek sekme, şerit yok.
      { key: 'events', icon: 'calendar', tabs: ['companyCalendar', 'pipeline'] },
      RESULTS,
      {
        key: 'sponsorship',
        icon: 'package',
        tabs: ['catalog', 'orders', 'entitlements', 'refundRequests'],
        pages: ['cart'],
      },
      {
        key: 'posts',
        icon: 'megaphone',
        tabs: ['companyPosts', 'segments'],
        standalone: (p) => [p.newPost, p.newTargetedPost],
      },
      {
        key: 'discovery',
        icon: 'compass',
        tabs: ['discovery', 'contactRequests', 'students'],
      },
      { key: 'messages', icon: 'messages', tabs: ['conversations', 'clubInquiries'] },
      { key: 'finance', icon: 'wallet', tabs: ['invoices', 'legalParties'] },
    ],
    footer: [
      {
        key: 'settings',
        icon: 'settings',
        tabs: ['companyProfile', 'team', 'invitations', 'audit'],
      },
    ],
  },
  // Üniversite (satıcı + onaylayan): 5 öğe + Ayarlar. Davetler yalnız platform yöneticisine.
  university: {
    items: [
      HOME,
      { key: 'approvals', icon: 'badgeCheck', tabs: ['offeringApprovals', 'clubClaims'] },
      { key: 'clubs', icon: 'building', tabs: ['clubs'] },
      INQUIRIES,
      SELLER_SPONSORSHIP,
      SELLER_FINANCE,
    ],
    footer: [
      { key: 'settings', icon: 'settings', tabs: ['profile', 'team', 'invitations', 'audit'] },
    ],
  },
};

/**
 * Rolün göremeyeceği sekmeler (ipucu; Go yine denetler). Kariyer merkezi (`career_staff`) üniversite temsilcisinin
 * yetkilerini **k-cs hariç** taşır (03 §5.0): profil, ekip, davet, paket onayı, sahiplik talepleri, denetim kaydı yok;
 * ticarette paketleri, satışları ve iade taleplerini görür; bakiye, hakediş, fatura ve fatura bilgileri yok
 * (`sellerManagerHint`, WEB-031). Şirkette işe alım (`recruiter`) denetim kaydını göremez (03 §5.21; sepeti de
 * göremez: üst çubuktaki simge `companyAdminHint`).
 */
const HIDDEN_FOR_ROLE: Partial<Record<string, readonly OrgNavTabKey[]>> = {
  career_staff: [
    'profile',
    'team',
    'invitations',
    'offeringApprovals',
    'clubClaims',
    'payments',
    'payouts',
    'invoices',
    'legalParties',
    'audit',
  ],
  // Prototip P2 (04 §2.3): işe alım rolü satın alma (Sponsorluk) ve Finans menüsünü görmez; Go yine denetler.
  recruiter: [
    'audit',
    // Davetler yalnız yöneticide (koro-design `ayarlar.html`: recruiter Şirket profili + Ekip görür; WEB-114).
    'invitations',
    'catalog',
    'orders',
    'entitlements',
    'refundRequests',
    'invoices',
    'legalParties',
  ],
};

export type OrgNavTab = {
  key: OrgNavTabKey;
  href: string;
  match?: readonly string[];
  /** Alt sayfaları da sekme sayfasıdır (`SPLIT_TABS`). */
  split?: true;
};

export type OrgNavItem = {
  key: OrgNavItemKey;
  icon: PanelIconName;
  suspended?: true;
  /** İlk görünen sekmenin adresi. */
  href: string;
  /** Ana sayfa yalnız kendi adresinde etkin (her panel yolu onun önekidir). */
  exact?: true;
  /** Görünen sekmeler; tek sekmeli öğede boş (şerit yok). */
  tabs: OrgNavTab[];
  pages?: { key: OrgNavPageKey; href: string }[];
  standalone?: readonly string[];
};

export type OrgNavOptions = {
  /** Satıcı ticareti açık mı (Q-91; `commerceOpen`). Alıcı şirkette kullanılmaz. */
  commerce: boolean;
  /** Kurumlar arası yazışma açık mı (WEB-189; `loadInquiriesOpen`). Verilmezse kapalı. */
  inquiries?: boolean;
  suspended?: boolean;
  platformAdmin?: boolean;
};

export function orgNav(
  kind: PanelKind,
  role: string | undefined,
  paths: OrgPanelPaths,
  { commerce, inquiries = false, suspended, platformAdmin = false }: OrgNavOptions,
): { items: OrgNavItem[]; footer: OrgNavItem[] } {
  const management = showsManagement(kind, role);
  const hidden = (role && HIDDEN_FOR_ROLE[role]) || [];
  const showInvitations = kind !== 'university' || universityPlatformHint(role, platformAdmin);
  const build = (defs: readonly ItemDef[]): OrgNavItem[] =>
    defs.flatMap((def) => {
      if (def.key !== 'home' && !management) return [];
      if (def.commerce && !commerce) return [];
      const tabs = def.tabs
        .filter(
          (key) =>
            !hidden.includes(key) &&
            (key !== 'invitations' || showInvitations) &&
            (inquiries || !INQUIRY_TABS.includes(key)),
        )
        .map((key): OrgNavTab => {
          const match = TAB_VIEWS[key]?.(paths);
          return {
            key,
            href: TAB_HREF[key](paths),
            ...(match ? { match } : {}),
            ...(SPLIT_TABS.includes(key) ? { split: true as const } : {}),
          };
        });
      const [first] = tabs;
      if (!first) return [];
      return [
        {
          key: def.key,
          icon: def.icon,
          // Keşif (üç sekme) ve Mesajlar öğrenci verisi içerir. Bağlantılar açıklamaya götürür.
          ...(suspended && kind === 'company' && (def.key === 'discovery' || def.key === 'messages')
            ? { suspended: true as const }
            : {}),
          href: first.href,
          ...(def.key === 'home' ? { exact: true as const } : {}),
          tabs: tabs.length > 1 ? tabs : [],
          ...(def.pages
            ? { pages: def.pages.map((key) => ({ key, href: PAGE_HREF[key](paths) })) }
            : {}),
          ...(def.standalone && tabs.length > 1 ? { standalone: def.standalone(paths) } : {}),
        },
      ];
    });
  const nav = ORG_NAV[kind];
  return { items: build(nav.items), footer: build(nav.footer) };
}

/**
 * Satıcının ticareti açık mı (Q-91 ipucu): org'un en az bir paketi (taslak dahil) ya da alacaklısı varsa açık. Go'da
 * org düzeyinde "ticaret açık" alanı yok; BE-234'ün `payout_account_missing` ölçütü de "en az bir teklif" ile başlar.
 * Okunamayan liste (`undefined`: yetki ya da hata) ticareti kapatmaz; karar Go'nun.
 */
export function commerceOpen(
  offerings: readonly unknown[] | undefined,
  payees: readonly unknown[] | undefined,
): boolean {
  if (offerings === undefined || payees === undefined) return true;
  return offerings.length > 0 || payees.length > 0;
}

export type OrgNavActionKey = 'newEvent' | 'newPost' | 'newOffering';

/** ⌘K "İşlemler" (sayfaya giden eylemler; etiketi `org.nav.actions.<anahtar>`). Yalnız yönetim menüsü görünürken. */
const ACTIONS: Record<PanelKind, readonly OrgNavActionKey[]> = {
  club: ['newEvent', 'newPost', 'newOffering'],
  company: ['newPost'],
  university: ['newOffering'],
};

const ACTION_HREF: Record<OrgNavActionKey, (p: OrgPanelPaths) => string> = {
  newEvent: (p) => p.newEvent,
  newPost: (p) => p.newPost,
  newOffering: (p) => p.newOffering,
};

/**
 * Komut paletinin eylemleri. "Sponsorluk paketi oluştur" ticaret kapalıyken de listelenir: ilk paket ticareti açar
 * (menüde Sponsorluk ondan sonra görünür). Kariyer merkezi paket yazmaz (`sellerManagerHint`).
 */
export function orgNavActions(
  kind: PanelKind,
  role: string | undefined,
  paths: OrgPanelPaths,
): { key: OrgNavActionKey; href: string }[] {
  if (!showsManagement(kind, role)) return [];
  return ACTIONS[kind]
    .filter((key) => key !== 'newOffering' || sellerManagerHint(role))
    .map((key) => ({ key, href: ACTION_HREF[key](paths) }));
}
