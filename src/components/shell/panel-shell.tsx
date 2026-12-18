'use client';

import { MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, SearchIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { DensityProvider } from '@/components/ui/density';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCommandShortcut } from '@/components/ui/command';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { PanelCommand } from './panel-command';
import { usePanelCollapsed } from './panel-collapse';
import { PANEL_ICONS } from './panel-icons';
import {
  isCurrentPage,
  itemCurrent,
  locate,
  type NavUrl,
  type PanelLocation,
  type PanelNav,
  type PanelNavItem,
  type PanelNavLink,
} from './panel-nav';

/**
 * Panel kabuğu (07 §3.3–3.4, §2.3–2.4; WEB-095): yönetim paneli ve kurum panelleri (WEB-096) aynı bileşeni kullanır.
 *
 * ```
 * [ortam şeridi]
 * ┌ yan menü 240 px (daralınca 64) ┬ üst çubuk: [Menü] konum           [Ara ⌘K] [uç] ┐
 * │ marka / kurum seçici            │ bölüm sekmeleri (öğenin sekmeleri)               │
 * │ gruplu menü + sayaçlar          │ sayfa (<main id="main"> sayfanın kendisinde)    │
 * │ alt öğeler · kullanıcı menüsü   │                                                  │
 * └─────────────────────────────────┴──────────────────────────────────────────────────┘
 * ```
 * - Kök `data-density="panel"` (panel yoğunluğu). Yan menü `zemin-ton`, ana alan beyaz; gölge yok.
 * - < 1024 px yan menü yerine üst çubukta "Menü" düğmesi, menü soldan `Sheet`. Menü tek `<nav aria-label="Panel
 *   menüsü">`; etkin öğe `aria-current` (`page` sayfanın kendisi, `true` alt sayfası), vurgu rengi ve limon nokta.
 * - Daralma tercihi çerezde (`usePanelCollapsed`); daralınca adlar ekran okuyucuda kalır, üzerine gelince ipucu.
 * - Öğenin sekmeleri (Faz A: eski rotalar) yalnız sekme sayfalarından birindeyken içerik üstünde `LinkTabs` olur.
 * - ⌘K / Ctrl+K komut paleti: menüdeki sayfalar (rol süzgeçli veri), `actions` ve `commandExtras` (ör. kayda git).
 *
 * Veri (`nav`, `actions`) sunucuda rol ipucuyla süzülmüş ve çevrilmiş gelir; yuvalar (`brand`, `userMenu`,
 * `topbarEnd`, `banner`, `commandExtras`) sunucu bileşeni olabilir. Yetki kararı yok.
 */
export type PanelShellProps = {
  nav: PanelNav;
  /** Yan menünün tepesi: işaret ve panel adı ya da kurum seçici (WEB-096). */
  brand: ReactNode;
  /** Yan menünün dibi: kullanıcı menüsü (`PanelUserMenu`). */
  userMenu: ReactNode;
  /** Üst çubuğun sağ ucu: "Sayfanı gör ↗", sepet. */
  topbarEnd?: ReactNode;
  /** Ortam şeridi (`EnvBanner`). */
  banner?: ReactNode;
  /** Komut paletinde "Eylemler" grubu (sayfaya giden eylemler: "Kulüp ekle"). */
  actions?: readonly PanelNavLink[];
  /** Komut paletinin ek grupları (`CommandGroup`; arama metni `useCommandState` ile okunur). */
  commandExtras?: ReactNode;
  children: ReactNode;
};

const EMPTY_SEARCH = { get: () => null };

export function PanelShell({
  nav,
  brand,
  userMenu,
  topbarEnd,
  banner,
  actions,
  commandExtras,
  children,
}: PanelShellProps) {
  const t = useTranslations('panel');
  const [collapsed, setCollapsed] = usePanelCollapsed();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const togglePalette = useCallback(() => setPalette((open) => !open), []);
  useCommandShortcut(togglePalette);

  return (
    <DensityProvider value="panel">
      <div
        data-density="panel"
        data-collapsed={collapsed ? 'true' : 'false'}
        className="group/panel flex min-h-dvh flex-1 flex-col bg-background"
      >
        {banner}
        <div className="flex min-h-0 flex-1">
          <aside
            aria-label={t('sidebar')}
            className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-secondary lg:flex group-data-[collapsed=true]/panel:w-16"
          >
            <div className="flex min-h-14 items-center px-3">{brand}</div>
            <Located>{(url) => <SideNav nav={nav} url={url} collapsed={collapsed} />}</Located>
            <div className="flex flex-col gap-1 border-t p-2">
              {userMenu}
              <Button
                variant="ghost"
                size="icon-sm"
                className="self-end group-data-[collapsed=true]/panel:self-center"
                aria-label={collapsed ? t('expand') : t('collapse')}
                onClick={() => setCollapsed(!collapsed)}
              >
                {collapsed ? (
                  <PanelLeftOpenIcon aria-hidden="true" />
                ) : (
                  <PanelLeftCloseIcon aria-hidden="true" />
                )}
              </Button>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b bg-background px-4 lg:px-8">
              <Button
                variant="ghost"
                size="icon-sm"
                className="-ml-2 lg:hidden"
                aria-label={t('menu')}
                aria-expanded={drawer}
                onClick={() => setDrawer(true)}
              >
                <MenuIcon aria-hidden="true" />
              </Button>
              <Located>{(url) => <Crumbs location={locate(nav, url)} />}</Located>
              <div className="ml-auto flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-keyshortcuts="Meta+K Control+K"
                  onClick={() => setPalette(true)}
                >
                  <SearchIcon aria-hidden="true" />
                  <span>{t('search')}</span>
                  <kbd
                    aria-hidden="true"
                    className="hidden rounded border px-1 font-sans text-xs text-muted-foreground sm:inline"
                  >
                    ⌘K
                  </kbd>
                </Button>
                {topbarEnd}
              </div>
            </header>
            <div className="min-w-0 flex-1 px-4 py-6 lg:p-8">
              <Located>{(url) => <SectionTabs location={locate(nav, url)} url={url} />}</Located>
              {children}
            </div>
          </div>
        </div>

        <Sheet open={drawer} onOpenChange={setDrawer}>
          <SheetContent
            side="left"
            className="max-w-72 gap-0 bg-secondary p-0 sm:max-w-72"
            aria-describedby={undefined}
          >
            <SheetTitle className="sr-only">{t('menu')}</SheetTitle>
            <div className="flex min-h-14 items-center px-3 pr-14">{brand}</div>
            <Located>
              {(url) => (
                <SideNav
                  nav={nav}
                  url={url}
                  collapsed={false}
                  onNavigate={() => setDrawer(false)}
                />
              )}
            </Located>
            <div className="border-t p-2">{userMenu}</div>
          </SheetContent>
        </Sheet>

        <PanelCommand
          open={palette}
          onOpenChange={setPalette}
          nav={nav}
          actions={actions}
          extras={commandExtras}
        />
      </div>
    </DensityProvider>
  );
}

/**
 * Geçerli adres (yol + sorgu). Sorgu `useSearchParams` ile okunur; ön çizimde (prerender) sorgu yoksa `Suspense`
 * yedeği yalnız yolla çizer, böylece kabuk sorgu yüzünden düşmez.
 */
function Located({ children }: { children: (url: NavUrl) => ReactNode }) {
  const pathname = usePathname();
  return (
    <Suspense fallback={children({ pathname, search: EMPTY_SEARCH })}>
      <WithSearch pathname={pathname}>{children}</WithSearch>
    </Suspense>
  );
}

function WithSearch({
  pathname,
  children,
}: {
  pathname: string;
  children: (url: NavUrl) => ReactNode;
}) {
  const search = useSearchParams();
  return children({ pathname, search });
}

/**
 * Kayan listede etkin öğeyi görünür alana getirir (yan menü dikey, sekme şeridi yatay). Yalnız listenin kendisi kayar;
 * `scrollIntoView` sayfayı da oynatırdı. Öğe zaten görünüyorsa kaydırma yerinde kalır.
 */
function useCurrentInView<T extends HTMLElement>(current: string | undefined) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const list = ref.current?.querySelector('ul');
    const item = list?.querySelector('[aria-current]');
    if (!list || !item) return;
    const box = list.getBoundingClientRect();
    const at = item.getBoundingClientRect();
    if (at.top < box.top || at.bottom > box.bottom) {
      list.scrollTop += at.top - box.top - (box.height - at.height) / 2;
    }
    if (at.left < box.left || at.right > box.right) {
      list.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
    }
  }, [current]);
  return ref;
}

function SideNav({
  nav,
  url,
  collapsed,
  onNavigate,
}: {
  nav: PanelNav;
  url: NavUrl;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations('panel');
  const location = locate(nav, url);
  const ref = useCurrentInView<HTMLElement>(location?.item.key);
  const item = (entry: PanelNavItem) => (
    <li key={entry.key}>
      <NavLink
        item={entry}
        current={itemCurrent(url, entry, location)}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
    </li>
  );
  return (
    <nav ref={ref} aria-label={t('nav')} className="flex min-h-0 flex-1 flex-col">
      <ul className="m-0 flex flex-1 list-none flex-col gap-4 overflow-y-auto p-2 panel-kayan-liste">
        {nav.groups.map((group) => (
          <li key={group.key}>
            {group.label ? (
              <p
                id={`panel-group-${group.key}`}
                className="mb-1 px-3 text-xs leading-4 font-medium text-muted-foreground group-data-[collapsed=true]/panel:sr-only"
              >
                {group.label}
              </p>
            ) : null}
            <ul
              aria-labelledby={group.label ? `panel-group-${group.key}` : undefined}
              className="m-0 flex list-none flex-col gap-0.5 p-0"
            >
              {group.items.map(item)}
            </ul>
          </li>
        ))}
      </ul>
      {nav.footer && nav.footer.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-0.5 border-t p-2">{nav.footer.map(item)}</ul>
      ) : null}
    </nav>
  );
}

const navLinkClassName =
  'relative flex min-h-11 items-center gap-3 lg:min-h-9 rounded-md px-3 text-sm font-medium text-foreground no-underline hover:bg-background/70 aria-[current]:bg-background aria-[current]:font-semibold aria-[current]:text-primary before:absolute before:left-1 before:size-1.5 before:rounded-full before:bg-koro-limon before:opacity-0 aria-[current]:before:opacity-100 group-data-[collapsed=true]/panel:justify-center group-data-[collapsed=true]/panel:px-0 [&_svg]:size-4 [&_svg]:shrink-0';

function NavLink({
  item,
  current,
  collapsed,
  onNavigate,
}: {
  item: PanelNavItem;
  current: 'page' | 'true' | undefined;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = PANEL_ICONS[item.icon];
  const link = (
    <Link href={item.href} aria-current={current} className={navLinkClassName} onClick={onNavigate}>
      <Icon aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate group-data-[collapsed=true]/panel:sr-only">
        {item.label}
      </span>
      {item.count ? (
        <span
          className={cn(
            'rounded-full px-1.5 text-xs leading-5 font-semibold tabular-nums group-data-[collapsed=true]/panel:absolute group-data-[collapsed=true]/panel:-top-1 group-data-[collapsed=true]/panel:right-0',
            item.count.alert
              ? 'bg-destructive text-destructive-foreground'
              : 'bg-background text-muted-foreground',
          )}
        >
          {item.count.value}
        </span>
      ) : null}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

/** Üst çubuktaki konum: menü öğesi ve (ilk sekme değilse) sekmesi. Ayrı gezinme bölgesi değil, düz metin. */
function Crumbs({ location }: { location: PanelLocation | undefined }) {
  if (!location) return <span className="min-w-0 flex-1" />;
  const { item, tab } = location;
  const showTab = tab && tab.href !== item.href;
  return (
    <p className="my-0 flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm text-muted-foreground">
      <Link
        href={item.href}
        className="truncate text-muted-foreground no-underline hover:underline"
      >
        {item.label}
      </Link>
      {showTab ? (
        <>
          <span aria-hidden="true">/</span>
          <span className="truncate font-medium text-foreground">{tab.label}</span>
        </>
      ) : null}
    </p>
  );
}

/**
 * Öğenin sekme şeridi: yalnız sekme sayfalarından birinin kendisindeyken (alt ayrıntı sayfasında şerit yok). Seçili
 * sekme `locate`'in seçtiğidir: aynı yolda sorgulu sekme ("Bekleyen" = `uyeler?durum=pending`) sorgusuzdan önce gelir.
 */
function SectionTabs({ location, url }: { location: PanelLocation | undefined; url: NavUrl }) {
  const tabs = location?.item.tabs;
  const active = tabs?.find((tab) => tab === location?.tab && isCurrentPage(url, tab.href));
  const ref = useCurrentInView<HTMLDivElement>(active?.key);
  if (!location || !tabs || tabs.length < 2 || !active) return null;
  return (
    <div ref={ref}>
      <LinkTabs
        label={location.item.label}
        value={active.key}
        items={tabs.map((tab) => ({ value: tab.key, href: tab.href, label: tab.label }))}
      />
    </div>
  );
}
