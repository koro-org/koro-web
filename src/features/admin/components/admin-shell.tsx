import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { EnvBanner } from '@/components/shell/env-banner';
import type { PanelNav, PanelNavItem } from '@/components/shell/panel-nav';
import { PanelShell } from '@/components/shell/panel-shell';
import { PanelUserMenu } from '@/components/shell/panel-user-menu';
import { SignedInGates } from '@/features/auth/components/signed-in-shell';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { readQueues } from '@/features/stats/server/read';
import { WebPushSync } from '@/features/web-push/components/web-push-sync';
import { Link } from '@/i18n/navigation';
import { serverEnv } from '@/lib/env';
import { ADMIN_PATH, DASHBOARD_PATH, PROFILE_PATH, SECURITY_PATH } from '@/lib/routes';

import { adminNavActions, adminNavGroups, navCount, type VisibleAdminNavItem } from '../nav';
import { canHint } from '../roles';
import { loadAdminContext } from '../server/context';
import { AdminRecordSearch } from './admin-record-search';

/**
 * Yönetim paneli kabuğu (07 §3.4, WEB-095): `PanelShell` + yönetimin menü tablosu (`adminNavGroups`, rol ipucu),
 * kuyruk sayaçları (`getAdminQueues`; okunamazsa sayaç yok), ⌘K eylemleri ve "kayda git" araması, ortam şeridi,
 * kullanıcı menüsü (eski rol kartının yerine: ad + platform rolleri), TOTP kurulu değilse uyarı bandı (platform
 * rolleri MFA'lı oturum ister; 03 §6.4). İçerik oturumlu kapıların içinde (`SignedInGates`). Yetki kararı yok.
 */
export async function AdminShell({ children }: { children: ReactNode }) {
  const ctx = await loadAdminContext();
  const [me, t, tNav, tRoles, tCommon, tPanel, queues] = await Promise.all([
    getCurrentUser(),
    getTranslations('admin.shell'),
    getTranslations('admin.nav'),
    getTranslations('admin.roles'),
    getTranslations('common'),
    getTranslations('panel'),
    ctx.roles.length > 0 ? readQueues() : null,
  ]);
  const visible = adminNavGroups(ctx.roles);
  const item = (entry: VisibleAdminNavItem): PanelNavItem => {
    const count = navCount(entry.queues, queues);
    return {
      key: entry.key,
      href: entry.href,
      label: tNav(`items.${entry.key}`),
      icon: entry.icon,
      ...(entry.match ? { match: entry.match } : {}),
      ...(entry.exact ? { exact: true } : {}),
      ...(count ? { count } : {}),
      tabs: entry.tabs.map((tab) => ({
        key: tab.key,
        href: tab.href,
        label: tNav(`tabs.${tab.key}`),
      })),
    };
  };
  const nav: PanelNav = {
    groups: visible.groups.map((group) => ({
      key: group.key ?? 'home',
      ...(group.key ? { label: tNav(`groups.${group.key}`) } : {}),
      items: group.items.map(item),
    })),
    footer: visible.footer.map(item),
  };
  const actions = adminNavActions(ctx.roles).map((action) => ({
    key: action.key,
    href: action.href,
    label: tNav(`actions.${action.key}`),
  }));
  const name = [me.first_name, me.last_name].filter(Boolean).join(' ');
  const appName = tCommon('appName');
  return (
    <PanelShell
      nav={nav}
      actions={actions}
      banner={
        <>
          <EnvBanner />
          {ctx.roles.length > 0 && !ctx.mfaEnabled ? (
            <div
              role="region"
              aria-label={t('mfaLabel')}
              className="border-b bg-warning px-4 py-2 text-sm text-warning-foreground"
            >
              {t('mfaMissing')} <Link href={SECURITY_PATH}>{t('mfaSetup')}</Link>
            </div>
          ) : null}
        </>
      }
      brand={
        <Link
          href={ADMIN_PATH}
          className="flex min-w-0 items-center gap-2 text-base font-bold text-foreground no-underline"
        >
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-sm text-primary-foreground"
          >
            {appName.slice(0, 1)}
          </span>
          <span className="truncate group-data-[collapsed=true]/panel:sr-only">{t('brand')}</span>
        </Link>
      }
      userMenu={
        <PanelUserMenu
          name={name || me.email}
          subtitle={ctx.roles.map((role) => tRoles(role)).join(' · ') || undefined}
          links={[
            { href: PROFILE_PATH, label: tPanel('profile') },
            { href: DASHBOARD_PATH, label: tPanel('personal') },
          ]}
        />
      }
      commandExtras={
        <AdminRecordSearch
          users={canHint(ctx.roles, 'userSearch')}
          orgs={canHint(ctx.roles, 'orgList')}
        />
      }
    >
      <SignedInGates>{children}</SignedInGates>
      <WebPushSync userId={me.user_id} serviceWorker={serverEnv().KORO_SERVICE_WORKER} />
    </PanelShell>
  );
}
