import { ADMIN_PATHS } from '@/lib/routes';
import type messages from '@/messages/tr.json';

import { FINANCE_NAV } from './finance/nav';
import { KVKK_NAV } from './privacy/nav';
import { ADMIN_ACTIONS, hasAnyRole, type PlatformRole } from './roles';

/**
 * Yönetim panelinin gezinme tablosu (WEB-015; saf, birim testli). **Bölüm bazlıdır ve genişletilebilir:** her bölüm
 * (`AdminNavGroup`) kendi öğelerini ve öğe başına onu görebilecek platform rollerini (ipucu, 03 §5) taşır. Finans
 * (WEB-017) ve KVKK/DPO (WEB-018) kendi bölüm dizilerini `features/admin/<alan>/nav.ts`'te tanımlayıp aşağıdaki
 * `ADMIN_NAV`'a ekler; öğe adı `admin.nav.items.<anahtar>`, bölüm adı `admin.nav.groups.<anahtar>` çevirisidir (tip
 * denetimi çevirisi olmayan anahtarı reddeder). Rolüne uyan öğesi olmayan bölüm gösterilmez. Yetki kararı değildir.
 */
type NavMessages = (typeof messages)['admin']['nav'];
export type AdminNavItemKey = keyof NavMessages['items'];
export type AdminNavGroupKey = keyof NavMessages['groups'];

export type AdminNavItem = {
  key: AdminNavItemKey;
  href: string;
  roles: readonly PlatformRole[];
};

export type AdminNavGroup = { key: AdminNavGroupKey; items: readonly AdminNavItem[] };

/** Operasyonel yönetim (WEB-015): hesaplar, organizasyonlar, moderasyon, katalog/politika, sistem. */
export const OPERATIONS_NAV: readonly AdminNavGroup[] = [
  {
    key: 'accounts',
    items: [
      { key: 'users', href: ADMIN_PATHS.users, roles: ADMIN_ACTIONS.userSearch },
      { key: 'platformRoles', href: ADMIN_PATHS.platformRoles, roles: ADMIN_ACTIONS.roleList },
      {
        key: 'eduVerifications',
        href: ADMIN_PATHS.eduVerifications,
        roles: ADMIN_ACTIONS.eduReview,
      },
    ],
  },
  {
    key: 'organizations',
    items: [
      { key: 'orgs', href: ADMIN_PATHS.orgs, roles: ADMIN_ACTIONS.orgList },
      { key: 'clubClaims', href: ADMIN_PATHS.clubClaims, roles: ADMIN_ACTIONS.claimList },
      {
        key: 'universities',
        href: ADMIN_PATHS.universities,
        roles: ADMIN_ACTIONS.universityManage,
      },
    ],
  },
  {
    // Otomatik toplama (WEB-092, BE-210): kaynaklar, toplanan etkinlikler (kaldırma istekleri gizli durumda), kulüpler.
    key: 'collection',
    items: [
      { key: 'ingestSources', href: ADMIN_PATHS.ingestSources, roles: ADMIN_ACTIONS.ingest },
      { key: 'importedEvents', href: ADMIN_PATHS.importedEvents, roles: ADMIN_ACTIONS.ingest },
      { key: 'importedClubs', href: ADMIN_PATHS.importedClubs, roles: ADMIN_ACTIONS.ingest },
    ],
  },
  {
    key: 'moderation',
    items: [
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
    key: 'catalog',
    items: [
      { key: 'skills', href: ADMIN_PATHS.skills, roles: ADMIN_ACTIONS.skillManage },
      { key: 'services', href: ADMIN_PATHS.services, roles: ADMIN_ACTIONS.serviceManage },
      { key: 'offerings', href: ADMIN_PATHS.offerings, roles: ADMIN_ACTIONS.offeringDecide },
      {
        key: 'commercePolicies',
        href: ADMIN_PATHS.commercePolicies,
        roles: ADMIN_ACTIONS.policyManage,
      },
      { key: 'formLintRules', href: ADMIN_PATHS.formLintRules, roles: ADMIN_ACTIONS.formLintRules },
    ],
  },
  {
    key: 'system',
    items: [
      { key: 'audit', href: ADMIN_PATHS.audit, roles: ADMIN_ACTIONS.auditList },
      { key: 'integrations', href: ADMIN_PATHS.integrations, roles: ADMIN_ACTIONS.integrations },
      {
        key: 'emailSuppressions',
        href: ADMIN_PATHS.emailSuppressions,
        roles: ADMIN_ACTIONS.emailSuppressions,
      },
    ],
  },
];

/** Bütün bölümler, gezinme sırasıyla. WEB-017: `...FINANCE_NAV`; WEB-018: `...KVKK_NAV`. */
export const ADMIN_NAV: readonly AdminNavGroup[] = [...OPERATIONS_NAV, ...FINANCE_NAV, ...KVKK_NAV];

/** Oturumdaki kullanıcının platform rollerine göre görünen bölümler (ipucu; rolü yoksa boş). */
export function adminNavGroups(
  roles: readonly string[],
  nav: readonly AdminNavGroup[] = ADMIN_NAV,
): AdminNavGroup[] {
  return nav
    .map((group) => ({ ...group, items: group.items.filter((i) => hasAnyRole(roles, i.roles)) }))
    .filter((group) => group.items.length > 0);
}
