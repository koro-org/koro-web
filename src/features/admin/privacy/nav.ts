import { ADMIN_PATHS } from '@/lib/routes';

import type { AdminNavGroup, AdminNavItem, AdminNavTab } from '../nav';
import { ADMIN_ACTIONS } from '../roles';

/**
 * KVKK/DPO ve talent denetçisinin menü parçaları (WEB-018; 07 §3.4, WEB-095). Roller 03 §5.5/§5.12/§5.22 ipucudur:
 * başvuru kuyruğunu platform yöneticisi de görür (yalnız ikinci onay bekleyenleri, k32); metinler, rıza amaçları ve
 * alt işleyen düzenlemesi yalnız DPO'nun; talent uçları yalnız talent denetçisinin (platform yöneticisi asla, Y1).
 * Menüde KVKK grubu üç öğedir; rıza amaçları, saklama süreleri ve alt işleyenler Ayarlar'da, imha kayıtları Denetim
 * kaydının sekmesi, talent Kişiler grubunda (yapılandırması Ayarlar'da).
 */
export const KVKK_NAV: AdminNavGroup = {
  key: 'kvkk',
  items: [
    {
      key: 'dataRequests',
      icon: 'fileText',
      href: ADMIN_PATHS.dataRequests,
      roles: ADMIN_ACTIONS.dsrList,
      queues: ['kvkk_requests'],
    },
    {
      key: 'breaches',
      icon: 'siren',
      href: ADMIN_PATHS.breaches,
      roles: ADMIN_ACTIONS.breachManage,
    },
    {
      key: 'notices',
      icon: 'bookText',
      href: ADMIN_PATHS.notices,
      roles: ADMIN_ACTIONS.noticeManage,
    },
  ],
};

export const KVKK_SETTINGS_TABS: readonly AdminNavTab[] = [
  { key: 'consentPurposes', href: ADMIN_PATHS.consentPurposes, roles: ADMIN_ACTIONS.purposeManage },
  {
    key: 'retentionPolicies',
    href: ADMIN_PATHS.retentionPolicies,
    roles: ADMIN_ACTIONS.retentionList,
  },
  { key: 'subprocessors', href: ADMIN_PATHS.subprocessors, roles: ADMIN_ACTIONS.subprocessorList },
];

export const DESTRUCTION_LOG_TAB: AdminNavTab = {
  key: 'destructionLogs',
  href: ADMIN_PATHS.destructionLogs,
  roles: ADMIN_ACTIONS.destructionLogList,
};

export const TALENT_ITEM: AdminNavItem = {
  key: 'talent',
  icon: 'chart',
  tabs: [
    {
      key: 'talentDistribution',
      href: ADMIN_PATHS.talentDistribution,
      roles: ADMIN_ACTIONS.talentAudit,
    },
    { key: 'talentSubject', href: ADMIN_PATHS.talentSubject, roles: ADMIN_ACTIONS.talentAudit },
  ],
};

export const TALENT_SETTINGS_TAB: AdminNavTab = {
  key: 'talentConfig',
  href: ADMIN_PATHS.talentConfig,
  roles: ADMIN_ACTIONS.talentAudit,
};
