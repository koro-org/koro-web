import { ADMIN_PATHS } from '@/lib/routes';

import type { AdminNavGroup } from '../nav';
import { ADMIN_ACTIONS } from '../roles';

/**
 * KVKK/DPO ve talent denetçisi bölümleri (WEB-018; `ADMIN_NAV`'a eklenir). Roller 03 §5.5/§5.12/§5.22 ipucudur:
 * başvuru kuyruğunu platform yöneticisi de görür (yalnız ikinci onay bekleyenleri, k32); metinler, rıza amaçları ve
 * alt işleyen düzenlemesi yalnız DPO'nun; talent uçları yalnız talent denetçisinin (platform yöneticisi asla, Y1).
 */
export const KVKK_NAV: readonly AdminNavGroup[] = [
  {
    key: 'privacy',
    items: [
      { key: 'dataRequests', href: ADMIN_PATHS.dataRequests, roles: ADMIN_ACTIONS.dsrList },
      { key: 'notices', href: ADMIN_PATHS.notices, roles: ADMIN_ACTIONS.noticeManage },
      {
        key: 'consentPurposes',
        href: ADMIN_PATHS.consentPurposes,
        roles: ADMIN_ACTIONS.purposeManage,
      },
      {
        key: 'retentionPolicies',
        href: ADMIN_PATHS.retentionPolicies,
        roles: ADMIN_ACTIONS.retentionList,
      },
      {
        key: 'destructionLogs',
        href: ADMIN_PATHS.destructionLogs,
        roles: ADMIN_ACTIONS.destructionLogList,
      },
      { key: 'breaches', href: ADMIN_PATHS.breaches, roles: ADMIN_ACTIONS.breachManage },
      {
        key: 'subprocessors',
        href: ADMIN_PATHS.subprocessors,
        roles: ADMIN_ACTIONS.subprocessorList,
      },
    ],
  },
  {
    key: 'talent',
    items: [
      {
        key: 'talentDistribution',
        href: ADMIN_PATHS.talentDistribution,
        roles: ADMIN_ACTIONS.talentAudit,
      },
      { key: 'talentConfig', href: ADMIN_PATHS.talentConfig, roles: ADMIN_ACTIONS.talentAudit },
      { key: 'talentSubject', href: ADMIN_PATHS.talentSubject, roles: ADMIN_ACTIONS.talentAudit },
    ],
  },
];
