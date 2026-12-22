import type { PanelIconName } from '@/components/shell/panel-icons';
import { TAX_ID_REVIEW_PARAM } from '@/features/org/list';
import type { QueueStats } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import type messages from '@/messages/tr.json';

import { FINANCE_NAV, FINANCE_SETTINGS_TABS } from './finance/nav';
import {
  DESTRUCTION_LOG_TAB,
  KVKK_NAV,
  KVKK_SETTINGS_TABS,
  TALENT_ITEM,
  TALENT_SETTINGS_TAB,
} from './privacy/nav';
import { ADMIN_ACTIONS, hasAnyRole, PLATFORM_ROLES, type PlatformRole } from './roles';

/**
 * Yönetim panelinin menü tablosu (07 §3.4, WEB-095; saf, birim testli): 5 grup + Genel bakış + altta Denetim kaydı ve
 * Ayarlar, toplam 23 öğe. Öğe ya tek sayfadır (`href` + `roles`) ya da Faz A'da eski rotaları toplayan sekmeli bir
 * bölümdür (`tabs`; adresi rolün gördüğü ilk sekme, sekme başına rol). Roller 03 §5 **ipucudur** (`ADMIN_ACTIONS`);
 * rolün hiçbir sekmesini göremediği öğe ve öğesi kalmayan grup gösterilmez. Yetki her uçta Go'da.
 *
 * Alanlar kendi parçalarını `features/admin/<alan>/nav.ts`'te tanımlar (finans: `FINANCE_NAV`, KVKK: `KVKK_NAV`,
 * ayar sekmeleri). Adlar `admin.nav.groups|items|tabs|actions.<anahtar>` çevirisi (tip denetimi zorlar). Kuyruk
 * öğesinin sayacı `getAdminQueues` alanlarının toplamıdır (`queues`); kabuk eşik aşılınca kırmızı gösterir.
 */
type NavMessages = (typeof messages)['admin']['nav'];
export type AdminNavItemKey = keyof NavMessages['items'];
export type AdminNavTabKey = keyof NavMessages['tabs'];
export type AdminNavGroupKey = keyof NavMessages['groups'];
export type AdminNavActionKey = keyof NavMessages['actions'];

/** Menü sayacına giren kuyruk alanları (BE-196 `getAdminQueues`). */
export type AdminQueueField = Exclude<keyof QueueStats, 'org_reviews' | 'oldest_waiting_at'>;

export type AdminNavTab = { key: AdminNavTabKey; href: string; roles: readonly PlatformRole[] };

type ItemBase = {
  key: AdminNavItemKey;
  icon: PanelIconName;
  /** Öğeyi etkin yapan başka yol önekleri (sekmesi olmayan alt rotalar). */
  match?: readonly string[];
  exact?: boolean;
  queues?: readonly AdminQueueField[];
};

export type AdminNavItem = ItemBase &
  ({ href: string; roles: readonly PlatformRole[] } | { tabs: readonly AdminNavTab[] });

export type AdminNavGroup = { key: AdminNavGroupKey | null; items: readonly AdminNavItem[] };

export type AdminNavTable = {
  groups: readonly AdminNavGroup[];
  footer: readonly AdminNavItem[];
};

/** Rolün gördüğü öğe: adres çözülmüş, sekmeler süzülmüş. */
export type VisibleAdminNavItem = Omit<ItemBase, 'key'> & {
  key: AdminNavItemKey;
  href: string;
  tabs: AdminNavTab[];
};

export type VisibleAdminNav = {
  groups: { key: AdminNavGroupKey | null; items: VisibleAdminNavItem[] }[];
  footer: VisibleAdminNavItem[];
};

/** Kuyruklar: doğrulama (öğrenci belgesi, kulüp sahiplenme, vergi kimliği), moderasyon, teklif onayı. */
const QUEUES: AdminNavGroup = {
  key: 'queues',
  items: [
    {
      key: 'verification',
      icon: 'badgeCheck',
      queues: ['student_documents', 'club_claims', 'tax_id_reviews'],
      tabs: [
        {
          key: 'eduVerifications',
          href: ADMIN_PATHS.eduVerifications,
          roles: ADMIN_ACTIONS.eduReview,
        },
        { key: 'clubClaims', href: ADMIN_PATHS.clubClaims, roles: ADMIN_ACTIONS.claimList },
        // WEB-091: vergi kimliği kararı bekleyen şirketler, kuruluş listesinin süzgeçli kuyruğu (liste orgList,
        // karar pad; Go'nun kuyruk sayısı da orgList rollerine).
        {
          key: 'taxIdReviews',
          href: `${ADMIN_PATHS.orgs}?${TAX_ID_REVIEW_PARAM}=1`,
          roles: ADMIN_ACTIONS.orgList,
        },
      ],
    },
    {
      key: 'moderation',
      icon: 'shieldAlert',
      queues: ['content_reports'],
      tabs: [
        { key: 'reviewQueue', href: ADMIN_PATHS.reviewQueue, roles: ADMIN_ACTIONS.moderation },
        { key: 'reports', href: ADMIN_PATHS.reports, roles: ADMIN_ACTIONS.moderation },
        {
          key: 'moderationActions',
          href: ADMIN_PATHS.moderationActions,
          roles: ADMIN_ACTIONS.moderation,
        },
      ],
    },
    {
      key: 'offerings',
      icon: 'tags',
      href: ADMIN_PATHS.offerings,
      roles: ADMIN_ACTIONS.offeringDecide,
    },
  ],
};

const PEOPLE: AdminNavGroup = {
  key: 'people',
  items: [
    { key: 'users', icon: 'users', href: ADMIN_PATHS.users, roles: ADMIN_ACTIONS.userSearch },
    {
      key: 'orgs',
      icon: 'building',
      // Kulüp ekleme formu (`/admin/kulupler/yeni`) kuruluşların altında (Faz B'de Sheet).
      match: [ADMIN_PATHS.newClub],
      tabs: [
        { key: 'orgs', href: ADMIN_PATHS.orgs, roles: ADMIN_ACTIONS.orgList },
        {
          key: 'universities',
          href: ADMIN_PATHS.universities,
          roles: ADMIN_ACTIONS.universityManage,
        },
      ],
    },
    TALENT_ITEM,
  ],
};

/**
 * Etkinlik toplama (WEB-092 ekranları, WEB-101 yerleşimi; Q-82 onay kuyruğu birinci sınıf ekran). Çekimler (BE-231)
 * `ADMIN_PATHS.ingestRuns`.
 */
export const INGEST_RUNS_PATH = ADMIN_PATHS.ingestRuns;

const INGEST: AdminNavGroup = {
  key: 'ingest',
  items: [
    {
      key: 'ingestQueue',
      icon: 'inbox',
      href: ADMIN_PATHS.importedEvents,
      roles: ADMIN_ACTIONS.ingest,
      // Kulüpler, onay kuyruğunun sekmesi (sekme şeridi WEB-101'in sayfasında).
      match: [ADMIN_PATHS.importedClubs],
    },
    {
      key: 'ingestSources',
      icon: 'radar',
      href: ADMIN_PATHS.ingestSources,
      roles: ADMIN_ACTIONS.ingest,
      // Eşleme ve Çıkışlar, kaynakların sekmeleri (`SourceTabs`; WEB-147, WEB-135).
      match: [ADMIN_PATHS.ingestMatches, ADMIN_PATHS.ingestOptOuts],
    },
    { key: 'ingestRuns', icon: 'history', href: INGEST_RUNS_PATH, roles: ADMIN_ACTIONS.ingest },
  ],
};

/** Altta: denetim kaydı (+ imha kayıtları) ve ayarlar (Faz A'da eski rotalar sekme; Faz B `/admin/ayarlar/*`). */
const FOOTER: readonly AdminNavItem[] = [
  {
    key: 'audit',
    icon: 'scroll',
    tabs: [
      { key: 'audit', href: ADMIN_PATHS.audit, roles: ADMIN_ACTIONS.auditList },
      DESTRUCTION_LOG_TAB,
    ],
  },
  {
    key: 'settings',
    icon: 'settings',
    tabs: [
      { key: 'platformRoles', href: ADMIN_PATHS.platformRoles, roles: ADMIN_ACTIONS.roleList },
      { key: 'skills', href: ADMIN_PATHS.skills, roles: ADMIN_ACTIONS.skillManage },
      { key: 'services', href: ADMIN_PATHS.services, roles: ADMIN_ACTIONS.serviceManage },
      {
        key: 'commercePolicies',
        href: ADMIN_PATHS.commercePolicies,
        roles: ADMIN_ACTIONS.policyManage,
      },
      {
        key: 'formLintRules',
        href: ADMIN_PATHS.formLintRules,
        roles: ADMIN_ACTIONS.formLintRules,
      },
      ...FINANCE_SETTINGS_TABS,
      ...KVKK_SETTINGS_TABS,
      TALENT_SETTINGS_TAB,
      { key: 'integrations', href: ADMIN_PATHS.integrations, roles: ADMIN_ACTIONS.integrations },
      {
        key: 'emailSuppressions',
        href: ADMIN_PATHS.emailSuppressions,
        roles: ADMIN_ACTIONS.emailSuppressions,
      },
    ],
  },
];

export const ADMIN_NAV: AdminNavTable = {
  groups: [
    {
      key: null,
      items: [
        {
          key: 'overview',
          icon: 'dashboard',
          href: ADMIN_PATHS.home,
          roles: PLATFORM_ROLES,
          exact: true,
        },
      ],
    },
    QUEUES,
    PEOPLE,
    INGEST,
    FINANCE_NAV,
    KVKK_NAV,
  ],
  footer: FOOTER,
};

function visibleItem(item: AdminNavItem, roles: readonly string[]): VisibleAdminNavItem | null {
  const { match, exact, queues } = item;
  const base = {
    key: item.key,
    icon: item.icon,
    ...(match ? { match } : {}),
    ...(exact ? { exact } : {}),
    ...(queues ? { queues } : {}),
  };
  if ('tabs' in item) {
    const tabs = item.tabs.filter((tab) => hasAnyRole(roles, tab.roles));
    return tabs.length > 0 ? { ...base, href: tabs[0]!.href, tabs } : null;
  }
  return hasAnyRole(roles, item.roles) ? { ...base, href: item.href, tabs: [] } : null;
}

/** Oturumdaki kullanıcının platform rollerine göre görünen menü (ipucu; rolü yoksa boş). */
export function adminNavGroups(
  roles: readonly string[],
  table: AdminNavTable = ADMIN_NAV,
): VisibleAdminNav {
  const items = (list: readonly AdminNavItem[]) =>
    list.map((item) => visibleItem(item, roles)).filter((item) => item !== null);
  return {
    groups: table.groups
      .map((group) => ({ key: group.key, items: items(group.items) }))
      .filter((group) => group.items.length > 0),
    footer: items(table.footer),
  };
}

/** Menü öğelerinin hepsi (tablo sırasıyla). */
export function allNavItems(table: AdminNavTable = ADMIN_NAV): AdminNavItem[] {
  return [...table.groups.flatMap((g) => g.items), ...table.footer];
}

/** Sekmeli öğede sekmelerin, tek sayfada öğenin adresleri. */
export function navHrefs(item: AdminNavItem): string[] {
  return 'tabs' in item ? item.tabs.map((tab) => tab.href) : [item.href];
}

/** Kuyruk sayacı eşiği: bu sayıda ve üstünde bekleyen iş sayacı kırmızı yapar (07 §3.4). */
export const QUEUE_ALERT_AT = 20;

/**
 * Öğenin sayacı: Go'nun saydığı (null olmayan) kuyrukların toplamı; hiçbiri sayılmadıysa ya da toplam 0'sa sayaç yok
 * (menüde sıfır gösterilmez; sıfırlar genel bakışta).
 */
export function navCount(
  queues: readonly AdminQueueField[] | undefined,
  stats: QueueStats | null,
): { value: number; alert: boolean } | undefined {
  if (!queues || !stats) return undefined;
  const value = queues.reduce((sum, field) => sum + (stats[field] ?? 0), 0);
  return value > 0 ? { value, alert: value >= QUEUE_ALERT_AT } : undefined;
}

/** Komut paletinin "Eylemler" grubu: sayfaya giden oluşturma eylemleri (rol ipucuyla). */
export const ADMIN_NAV_ACTIONS: readonly {
  key: AdminNavActionKey;
  href: string;
  roles: readonly PlatformRole[];
}[] = [
  { key: 'newClub', href: ADMIN_PATHS.newClub, roles: ADMIN_ACTIONS.clubManage },
  { key: 'newDataRequest', href: ADMIN_PATHS.newDataRequest, roles: ADMIN_ACTIONS.dsrManage },
  { key: 'newBreach', href: ADMIN_PATHS.newBreach, roles: ADMIN_ACTIONS.breachManage },
  { key: 'newNotice', href: ADMIN_PATHS.newNotice, roles: ADMIN_ACTIONS.noticeManage },
  {
    key: 'newLegalParty',
    href: ADMIN_PATHS.finance.newLegalParty,
    roles: ADMIN_ACTIONS.legalPartyManage,
  },
];

export function adminNavActions(roles: readonly string[]) {
  return ADMIN_NAV_ACTIONS.filter((action) => hasAnyRole(roles, action.roles));
}
