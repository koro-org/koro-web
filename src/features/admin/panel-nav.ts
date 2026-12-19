import type { useTranslations } from 'next-intl';

import type { PanelIconName } from '@/components/shell/panel-icons';
import type {
  PanelCommandEntry,
  PanelNav,
  PanelNavGroup,
  PanelNavItem,
} from '@/components/shell/panel-nav';
import { ORG_REVIEWS, PENDING_CLAIMS, type QueueKey, queueRows } from '@/features/stats/queues';
import type { QueueStats } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { financeTasks } from './home/finance';
import type { AdminTitleKey } from './metadata';
import {
  adminNavActions,
  adminNavGroups,
  navCount,
  type AdminNavGroupKey,
  type AdminNavItemKey,
  type VisibleAdminNavItem,
} from './nav';
import { canHint } from './roles';

type Translate = ReturnType<typeof useTranslations<'admin'>>;

const GROUP_ICONS = {
  queues: 'badgeCheck',
  people: 'users',
  ingest: 'radar',
  finance: 'wallet',
  kvkk: 'shieldCheck',
  auditSettings: 'settings',
} as const satisfies Record<AdminNavGroupKey, PanelIconName>;

const PAGE_TITLES: Partial<Record<AdminNavItemKey, AdminTitleKey>> = {
  overview: 'home',
  users: 'users',
  offerings: 'offerings',
  orders: 'financeOrders',
  receivables: 'receivables',
  invoices: 'invoices',
  ledger: 'ledger',
  ingestQueue: 'importedEvents',
  ingestSources: 'ingestSources',
  ingestRuns: 'ingestRuns',
  dataRequests: 'dataRequests',
  notices: 'notices',
  breaches: 'breaches',
};

function filteredPath({ pathname, query }: typeof ORG_REVIEWS | typeof PENDING_CLAIMS) {
  return `${pathname}?${new URLSearchParams(query)}`;
}

/**
 * Menü ve arama aynı rol süzgecinden geçer. Her adres tek sonuçtur. İlk sekme öğeyle
 * aynı adrese açıldığında iki adı da tutarız. Sayaç okunamasa bile görev aranabilir.
 */
export function adminPanelNav(roles: readonly string[], queues: QueueStats | null, t: Translate) {
  const visible = adminNavGroups(roles);
  const pages = new Map<string, PanelCommandEntry>();
  const add = (entry: PanelCommandEntry) => {
    const previous = pages.get(entry.href);
    if (previous) {
      previous.aliases = [...(previous.aliases ?? []), entry.label, ...(entry.aliases ?? [])];
    } else {
      pages.set(entry.href, entry);
    }
  };
  const secondApprovalOnly = !canHint(roles, 'dsrManage');
  const rows = queues ? queueRows(queues, secondApprovalOnly) : [];
  const task = (key: QueueKey | 'ingestQueue') => {
    const aliases = [t(`home.pending.${key}`), t(`home.pending.open.${key}`)];
    const count = rows.find((row) => row.key === key)?.value;
    if (count) aliases.push(t(`home.pending.summary.${key}`, { count }));
    return aliases;
  };
  const item = (entry: VisibleAdminNavItem): PanelNavItem => {
    const { key, icon, href, match, exact } = entry;
    const label = t(`nav.items.${key}`);
    const count = navCount(entry.queues, queues);
    const tabs = entry.tabs.map((tab) => {
      const name = t(`nav.tabs.${tab.key}`);
      const aliases = [name];
      if (tab.href === href) aliases.push(label);
      if (tab.key !== 'taxIdReviews') aliases.push(t(`titles.${tab.key}`));
      let title = name;
      let path = tab.href;
      switch (tab.key) {
        case 'financeOrgs':
          title = t('titles.financeOrgs');
          break;
        case 'reviewQueue':
          title = t('nav.search.postReview');
          break;
        case 'taxIdReviews':
          title = t('nav.search.taxReview');
          aliases.push(...task('taxIdReviews'));
          break;
        case 'reports':
          aliases.push(...task('contentReports'));
          break;
        case 'eduVerifications':
          aliases.push(...task('studentDocuments'));
          break;
        case 'clubClaims':
          aliases.push(t('clubClaims.title'), ...task('clubClaims'));
          path = filteredPath(PENDING_CLAIMS);
          break;
        case 'formLintRules':
          aliases.push(t('lintRules.title'));
          break;
        case 'orgs':
          add({
            key: 'orgReviews',
            label: t('home.pending.orgReviews'),
            href: filteredPath(ORG_REVIEWS),
            icon,
            aliases: [t('nav.search.orgReview'), ...task('orgReviews')],
          });
          break;
      }
      add({
        key: `${key}.${tab.key}`,
        label: title,
        href: path,
        icon,
        hint:
          tab.key === 'financeOrgs' ? t('nav.groups.finance') : title !== label ? label : undefined,
        aliases,
      });
      return { key: tab.key, href: tab.href, label: name };
    });

    if (tabs.length === 0) {
      const aliases: string[] = [];
      const title = PAGE_TITLES[key];
      if (title) aliases.push(t(`titles.${title}`));
      if (key === 'overview') aliases.push(t('home.title'));
      if (key === 'ingestQueue') aliases.push(t('nav.search.eventQueue'), ...task('ingestQueue'));
      if (key === 'dataRequests')
        aliases.push(...task(secondApprovalOnly ? 'kvkkRequestsSecondApproval' : 'kvkkRequests'));
      if (key === 'notices') aliases.push(t('privacy.notices.title'));
      if (key === 'breaches') aliases.push(t('privacy.breaches.title'));
      add({ key, label, href, icon, aliases });
    }
    return { key, href, label, icon, match, exact, count, tabs };
  };

  const groups: PanelNavGroup[] = visible.groups.map((group) => ({
    key: group.key ?? 'home',
    ...(group.key ? { label: t(`nav.groups.${group.key}`), icon: GROUP_ICONS[group.key] } : {}),
    items: group.items.map(item),
  }));
  if (visible.footer.length) {
    groups.push({
      key: 'auditSettings',
      label: t('nav.groups.auditSettings'),
      icon: GROUP_ICONS.auditSettings,
      items: visible.footer.map(item),
    });
  }
  if (canHint(roles, 'ingest')) {
    add({
      key: 'importedClubs',
      href: ADMIN_PATHS.importedClubs,
      label: t('ingest.queue.clubsTab'),
      icon: 'inbox',
      hint: t('nav.items.ingestQueue'),
    });
    add({
      key: 'ingestMatches',
      href: ADMIN_PATHS.ingestMatches,
      label: t('titles.ingestMatches'),
      aliases: [t('ingest.sources.matchesTab')],
      icon: 'radar',
      hint: t('nav.items.ingestSources'),
    });
    add({
      key: 'ingestOptOuts',
      href: ADMIN_PATHS.ingestOptOuts,
      label: t('ingest.sources.optOutsTab'),
      icon: 'radar',
      hint: t('nav.items.ingestSources'),
    });
  }
  for (const { key, href } of financeTasks(roles)) {
    add({
      key: `finance.${key}`,
      href,
      label: t(`home.finance.${key}`),
      hint: t('nav.groups.finance'),
      icon: 'wallet',
    });
  }
  const nav: PanelNav = {
    groups,
    grouped: {
      homeTitle: t('home.title'),
      search: t('nav.search.menu'),
      pages: [...pages.values()],
    },
  };
  const actions = adminNavActions(roles).map(({ key, href }) => ({
    key,
    href,
    label: t(`nav.actions.${key}`),
    aliases: [t(`titles.${key}`)],
  }));
  return { nav, actions };
}
