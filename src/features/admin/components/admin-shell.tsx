import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { EnvBanner } from '@/components/shell/env-banner';
import { readPanelCollapsed } from '@/components/shell/panel-menu-server';
import { PanelShell } from '@/components/shell/panel-shell';
import { PanelUserMenu } from '@/components/shell/panel-user-menu';
import { Link } from '@/components/shell/shell-parts';
import { SignedInGates } from '@/features/auth/components/signed-in-shell';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { readQueues } from '@/features/stats/server/read';
import { WebPushSync } from '@/features/web-push/components/web-push-sync';
import { serverEnv } from '@/lib/env';
import { ADMIN_PATH, DASHBOARD_PATH, PROFILE_PATH, SECURITY_PATH } from '@/lib/routes';

import { settle } from '../home/server/read';
import { adminPanelNav } from '../panel-nav';
import { canHint } from '../roles';
import { loadAdminContext } from '../server/context';
import { AdminRecordSearch } from './admin-record-search';
import { ListReturnProvider } from './list-return';

/**
 * Yönetim paneli kabuğu (07 §3.4, WEB-095): `PanelShell` + yönetimin menü tablosu (`adminNavGroups`, rol ipucu),
 * kuyruk sayaçları (`getAdminQueues`; okunamazsa sayaç yok), ⌘K eylemleri ve "kayda git" araması, ortam şeridi,
 * kullanıcı menüsü (eski rol kartının yerine: ad + platform rolleri), TOTP kurulu değilse uyarı bandı (platform
 * rolleri MFA'lı oturum ister; 03 §6.4). İçerik oturumlu kapıların içinde (`SignedInGates`). Yetki kararı yok.
 */
export async function AdminShell({ children }: { children: ReactNode }) {
  const ctx = await loadAdminContext();
  const [me, t, tNav, tRoles, tCommon, tPanel, queues, collapsed] = await Promise.all([
    getCurrentUser(),
    getTranslations('admin.shell'),
    getTranslations('admin'),
    getTranslations('admin.roles'),
    getTranslations('common'),
    getTranslations('panel'),
    ctx.roles.length > 0 ? settle(readQueues()) : null,
    readPanelCollapsed(),
  ]);
  const { nav, actions } = adminPanelNav(ctx.roles, queues?.ok ? queues.value : null, tNav);
  const name = [me.first_name, me.last_name].filter(Boolean).join(' ');
  const appName = tCommon('appName');
  return (
    <PanelShell
      nav={nav}
      collapsed={collapsed}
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
            className="flex size-7.5 shrink-0 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground"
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
      <SignedInGates>
        <ListReturnProvider key={ctx.userId}>{children}</ListReturnProvider>
      </SignedInGates>
      <WebPushSync userId={me.user_id} serviceWorker={serverEnv().KORO_SERVICE_WORKER} />
    </PanelShell>
  );
}
