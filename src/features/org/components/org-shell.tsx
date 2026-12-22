import { ExternalLinkIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { EnvBanner } from '@/components/shell/env-banner';
import { readPanelCollapsed } from '@/components/shell/panel-menu-server';
import type { PanelNav, PanelNavItem } from '@/components/shell/panel-nav';
import { PanelShell } from '@/components/shell/panel-shell';
import { PanelUserMenu } from '@/components/shell/panel-user-menu';
import { buttonVariants } from '@/components/ui/button';
import { SignedInGates } from '@/features/auth/components/signed-in-shell';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { PendingMenuLoading } from '@/features/company/home/pending-menu';
import { PendingSlot } from '@/features/company/home/pending-slot';
import { inquiryMenu } from '@/features/club-inquiries/server/status';
import { companyAdminHint } from '@/features/company/roles';
import { publicMediaUrl } from '@/features/public/media';
import { orgPath } from '@/features/public/paths';
import { WebPushSync } from '@/features/web-push/components/web-push-sync';
import { Link } from '@/i18n/navigation';
import { serverEnv } from '@/lib/env';
import { DASHBOARD_PATH, orgPanelPaths, PROFILE_PATH, type PanelKind } from '@/lib/routes';

import { orgNav, orgNavActions, type OrgNavItem } from '../nav';
import { managedOrgs } from '../roles';
import type { OrgContext } from '../server/context';
import { loadCommerceOpen, loadSwitcherMemberships } from '../server/shell';
import { OrgCartButton } from './org-cart-button';
import { OrgStatusBand } from './org-status-band';
import { OrgSwitcher, type SwitcherGroup } from './org-switcher';

const SWITCHER_KINDS: readonly PanelKind[] = ['club', 'company', 'university'];

/**
 * Kurum panelinin kabuğu (07 §3.3; WEB-096): yönetim paneliyle aynı `PanelShell`. Yan menünün tepesinde kurum
 * seçici (`OrgSwitcher`), menü türün tablosundan (`orgNav`: rol ipucu sekme düzeyinde, ticaret kapalıysa Sponsorluk
 * ve Finans yok; kurumlar arası yazışma kapalıysa Talepler, Kulüpler sekmesi ve talep sayısı yok), altta Ayarlar ve kullanıcı
 * menüsü (ad, rol, Profil, Kişisel alan, Çıkış). Üst çubukta "Sayfanı gör"
 * (public sayfası olan türde) ve şirkette sepet. Kurumun durumu (askı, inceleme, vergi kimliği) tek bant
 * (`OrgStatusBand`). İçerik oturumlu kapıların içinde (`SignedInGates`). Site üst çubuğu yok (iki menü üst üste
 * olmaz). Şirket yöneticisinde sepetin solunda bekleyenler (WEB-167; `PendingSlot` kendi `Suspense`'inde, kabuğu
 * bekletmez); işe alım rolünde de bekleyenler çizilir, Go yalnız izinli satırları (adım) verir (WEB-188), sepet
 * yalnız yöneticide. Kulüp yöneticisinde de bekleyenler var (WEB-197). Yetki kararı yok.
 */
export async function OrgShell({ ctx, children }: { ctx: OrgContext; children: ReactNode }) {
  const [t, tNav, tRoles, tPanel, tBadge, me, memberships, commerce, inquiries, collapsed] =
    await Promise.all([
      getTranslations('org.shell'),
      getTranslations('org.nav'),
      getTranslations('org.roles'),
      getTranslations('panel'),
      getTranslations('clubInquiries.badge'),
      getCurrentUser(),
      loadSwitcherMemberships(),
      loadCommerceOpen(ctx),
      inquiryMenu(ctx),
      readPanelCollapsed(),
    ]);
  const visible = orgNav(ctx.kind, ctx.role, ctx.paths, {
    commerce,
    inquiries: inquiries.open,
    platformAdmin: ctx.platformAdmin,
    suspended: ctx.org.status === 'suspended',
  });
  const navLabel = (entry: OrgNavItem, label: string) =>
    entry.suspended ? tNav('suspended', { label }) : label;
  // Kurumlar arası taleplerin sayısı (WEB-203): kulüp ve üniversitede Talepler'de, şirkette Mesajlar'da.
  const inquiryItem = ctx.kind === 'company' ? 'messages' : 'inquiries';
  const attention = inquiries.attention;
  const item = (entry: OrgNavItem): PanelNavItem => ({
    key: entry.key,
    href: entry.href,
    label: navLabel(entry, tNav(`items.${entry.key}`)),
    ...(ctx.kind === 'university' && entry.tabs[0]?.key === 'offeringApprovals'
      ? { aliases: [tNav('tabs.offeringApprovals'), tNav('offeringSearch')] }
      : {}),
    suspended: entry.suspended,
    ...(entry.suspended ? { title: tNav(`items.${entry.key}`) } : {}),
    icon: entry.icon,
    ...(entry.key === inquiryItem && attention > 0
      ? {
          count: {
            value: attention,
            label: tBadge(ctx.kind === 'company' ? 'company' : 'host', { count: attention }),
          },
        }
      : {}),
    ...(entry.exact ? { exact: true } : {}),
    ...(entry.tabs.length > 0
      ? {
          tabs: entry.tabs.map((tab) => ({
            key: tab.key,
            href: tab.href,
            ...(tab.match ? { match: tab.match } : {}),
            ...(tab.split ? { split: true } : {}),
            // Askı yalnız öğrenci verisini kapatır; kulüplerle yazışma okunur kalır (WEB-189).
            label:
              tab.key === 'clubInquiries'
                ? tNav(`tabs.${tab.key}`)
                : navLabel(entry, tNav(`tabs.${tab.key}`)),
          })),
        }
      : {}),
    ...(entry.standalone ? { standalone: entry.standalone } : {}),
    ...(entry.pages ? { pages: entry.pages.map((page) => ({ ...page, label: t(page.key) })) } : {}),
  });
  const nav: PanelNav = {
    groups: [{ key: 'main', items: visible.items.map(item) }],
    footer: visible.footer.map(item),
  };
  const actions = orgNavActions(ctx.kind, ctx.role, ctx.paths).map((action) => ({
    key: action.key,
    href: action.href,
    label: tNav(`actions.${action.key}`),
  }));
  const groups: SwitcherGroup[] = SWITCHER_KINDS.map((kind) => ({
    kind,
    orgs: managedOrgs(memberships.items, kind).map((org) => ({
      ...org,
      href: orgPanelPaths(kind, org.orgId).home,
    })),
  }));
  const logo = publicMediaUrl(ctx.org.logo_public_url, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
  const publicPage = orgPath(ctx.kind, ctx.org.slug);
  const name = [me.first_name, me.last_name].filter(Boolean).join(' ');
  return (
    <PanelShell
      nav={nav}
      collapsed={collapsed}
      actions={actions}
      banner={
        <>
          <EnvBanner />
          <OrgStatusBand org={ctx.org} />
        </>
      }
      brand={
        <OrgSwitcher
          current={{
            orgId: ctx.orgId,
            name: ctx.org.name,
            kind: ctx.kind,
            ...(logo ? { logo } : {}),
          }}
          groups={groups}
          failed={memberships.failed}
          personalHref={DASHBOARD_PATH}
        />
      }
      topbarEnd={
        <>
          {publicPage ? (
            <Link
              href={publicPage}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              <ExternalLinkIcon aria-hidden="true" />
              <span className="max-sm:sr-only">{t('viewPage')}</span>
            </Link>
          ) : null}
          {(ctx.kind === 'company' || ctx.kind === 'club') && ctx.management ? (
            <Suspense fallback={<PendingMenuLoading />}>
              <PendingSlot ctx={ctx} />
            </Suspense>
          ) : null}
          {ctx.kind === 'company' && ctx.management && companyAdminHint(ctx.role) ? (
            <OrgCartButton orgId={ctx.orgId} userId={ctx.userId} />
          ) : null}
        </>
      }
      userMenu={
        <PanelUserMenu
          name={name || me.email}
          subtitle={
            ctx.role
              ? tRoles.has(ctx.role as never)
                ? tRoles(ctx.role as never)
                : ctx.role
              : undefined
          }
          links={[
            { href: PROFILE_PATH, label: tPanel('profile') },
            { href: DASHBOARD_PATH, label: tPanel('personal') },
          ]}
        />
      }
    >
      <SignedInGates>{children}</SignedInGates>
      <WebPushSync userId={me.user_id} serviceWorker={serverEnv().KORO_SERVICE_WORKER} />
    </PanelShell>
  );
}
