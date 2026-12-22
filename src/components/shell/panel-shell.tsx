'use client';

import {
  ChevronDownIcon,
  CirclePauseIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useCurrentInView } from '@/components/ui/current-in-view';
import { DensityProvider } from '@/components/ui/density';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCommandShortcut } from '@/components/ui/command';
import { ThemeMenu } from '@/features/theme/theme-menu';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { PanelCommand } from './panel-command';
import { usePanelCollapsed } from './panel-collapse';
import { PANEL_ICONS } from './panel-icons';
import {
  itemCurrent,
  locate,
  type NavUrl,
  type PanelCommandEntry,
  type PanelLocation,
  type PanelNav,
  type PanelNavGroup,
  type PanelNavItem,
} from './panel-nav';
import { Located, PanelNavContext } from './panel-section';

/**
 * Panel kabuğu (07 §3.3–3.4, §2.3–2.4; WEB-095): yönetim paneli ve kurum panelleri (WEB-096) aynı bileşeni kullanır.
 *
 * ```
 * [ortam şeridi]
 * ┌ yan menü 240 px (daralınca 64) ┬ üst çubuk: [Menü] konum           [Ara ⌘K] [uç] ┐
 * │ marka / kurum seçici            │ sayfa (<main id="main"> sayfanın kendisinde):    │
 * │ gruplu menü + sayaçlar          │ başlık → bölüm sekmeleri → içerik                │
 * │ alt öğeler · kullanıcı menüsü   │                                                  │
 * └─────────────────────────────────┴──────────────────────────────────────────────────┘
 * ```
 * - Kök `data-density="panel"` (panel yoğunluğu). Yan menü `zemin-ton`, ana alan beyaz; gölge yok.
 * - < 1024 px yan menü yerine üst çubukta "Menü" düğmesi, menü soldan `Sheet`. Menü tek `<nav aria-label="Panel
 *   menüsü">`; etkin öğe `aria-current` (`page` sayfanın kendisi, `true` alt sayfası), vurgu rengi ve limon nokta.
 * - Daralma tercihi çerezde (`panel-menu.ts`; sunucu da okur, sayfa sonradan yana kaymaz); daralınca adlar ekran okuyucuda kalır, üzerine gelince ipucu.
 * - Öğenin sekmelerini kabuk çizmez: sekme sayfasında h1 bölümün adıdır ve şerit onun altındadır (`PanelBaslik` →
 *   `PanelSectionHeading`, gezinme verisi `PanelNavContext` ile). Dört panelde ve bütün hâllerde aynı (WEB-193).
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
  /** Komut paletinde "İşlemler" grubu (sayfaya giden eylemler: "Kulüp ekle"). */
  actions?: readonly PanelCommandEntry[];
  /** Komut paletinin ek grupları (`CommandGroup`; arama metni `useCommandState` ile okunur). */
  commandExtras?: ReactNode;
  /** İsteğin yan menü tercihi (`readPanelCollapsed`). */
  collapsed?: boolean;
  children: ReactNode;
};

export function PanelShell({
  nav,
  brand,
  userMenu,
  topbarEnd,
  banner,
  actions,
  commandExtras,
  collapsed: initialCollapsed = false,
  children,
}: PanelShellProps) {
  const t = useTranslations('panel');
  const [collapsed, setCollapsed] = usePanelCollapsed(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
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
            className={cn(
              'sticky top-0 hidden h-dvh shrink-0 flex-col bg-secondary lg:flex group-data-[collapsed=true]/panel:w-16',
              nav.grouped ? 'w-66' : 'w-60 border-r',
            )}
          >
            <div
              className={cn(
                'flex min-h-14 items-center px-3',
                nav.grouped && 'min-h-16 px-5.5 group-data-[collapsed=true]/panel:px-4',
              )}
            >
              {brand}
            </div>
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
            <header
              className={cn(
                'sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b bg-background px-4',
                nav.grouped ? 'lg:min-h-16 lg:px-[clamp(2rem,4vw,4.5rem)]' : 'lg:px-8',
              )}
            >
              <Button
                ref={menuButton}
                variant="ghost"
                size="icon-sm"
                className="-ml-3.5 lg:hidden"
                aria-label={t('menu')}
                aria-expanded={drawer}
                onClick={() => setDrawer(true)}
              >
                <MenuIcon aria-hidden="true" />
              </Button>
              <Located>
                {(url) => <Crumbs location={locate(nav, url)} homeTitle={nav.grouped?.homeTitle} />}
              </Located>
              <div className="ml-auto flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-keyshortcuts="Meta+K Control+K"
                  onClick={() => setPalette(true)}
                >
                  <SearchIcon aria-hidden="true" />
                  <span className="max-sm:sr-only">{nav.grouped?.search ?? t('search')}</span>
                  <kbd
                    aria-hidden="true"
                    className="hidden rounded border px-1 font-sans text-xs text-muted-foreground sm:inline"
                  >
                    ⌘K
                  </kbd>
                </Button>
                <ThemeMenu />
                {topbarEnd}
              </div>
            </header>
            <div
              className={cn(
                'min-w-0 flex-1 px-4 py-6',
                nav.grouped ? 'lg:px-[clamp(2rem,4vw,4.5rem)] lg:py-10' : 'lg:p-8',
              )}
            >
              <PanelNavContext value={nav}>{children}</PanelNavContext>
            </div>
          </div>
        </div>

        <Sheet open={drawer} onOpenChange={setDrawer}>
          <SheetContent
            side="left"
            className="max-w-72 gap-0 bg-secondary p-0 sm:max-w-72"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              menuButton.current?.focus();
            }}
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
  const current = location?.item.key;
  const ref = useCurrentInView(`${current}:${collapsed}`);
  const grouped = nav.grouped && !collapsed;
  const id = useId();
  const item = (entry: PanelNavItem) => (
    <li key={entry.key}>
      <NavLink
        item={entry}
        current={itemCurrent(url, entry, location)}
        collapsed={collapsed}
        grouped={!!grouped}
        onNavigate={onNavigate}
      />
    </li>
  );
  return (
    <nav aria-label={t('nav')} className="flex min-h-0 flex-1 flex-col">
      <ul
        ref={ref}
        className={cn(
          'm-0 flex flex-1 list-none flex-col overflow-y-auto panel-kayan-liste',
          grouped ? 'scroll-py-2 gap-1 px-3 py-3.5' : 'gap-4 p-2',
        )}
      >
        {nav.groups.map((group) =>
          grouped && group.icon && group.label ? (
            <FoldGroup
              key={`${group.key}:${current}:${location?.tab?.key}`}
              group={group}
              active={group.items.some((entry) => entry.key === current)}
            >
              {group.items.map(item)}
            </FoldGroup>
          ) : (
            <li key={group.key}>
              {group.label ? (
                <p
                  id={`${id}-${group.key}`}
                  className="mb-1 px-3 text-xs leading-4 font-medium text-muted-foreground group-data-[collapsed=true]/panel:sr-only"
                >
                  {group.label}
                </p>
              ) : null}
              <ul
                aria-labelledby={group.label ? `${id}-${group.key}` : undefined}
                className="m-0 flex list-none flex-col gap-0.5 p-0"
              >
                {group.items.map(item)}
              </ul>
            </li>
          ),
        )}
      </ul>
      {nav.footer && nav.footer.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-0.5 border-t p-2">{nav.footer.map(item)}</ul>
      ) : null}
    </nav>
  );
}

/** Sayfa değişince yeni bölüm açık başlar. Kullanıcı diğer bölümleri de bağımsız açabilir. */
function FoldGroup({
  group,
  active,
  children,
}: {
  group: PanelNavGroup;
  active: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(active);
  const id = useId();
  const Icon = PANEL_ICONS[group.icon!];
  return (
    <li>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={expanded}
        aria-controls={id}
        className="w-full justify-start gap-3 rounded-[14px] px-3.5 text-left font-medium whitespace-normal hover:bg-background/70 aria-expanded:font-semibold lg:panel:min-h-11.5"
        onClick={() => setExpanded(!expanded)}
      >
        <Icon aria-hidden="true" />
        {group.label}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn('ml-auto text-muted-foreground', expanded && 'rotate-180')}
        />
      </Button>
      <ul
        id={id}
        hidden={!expanded}
        aria-label={group.label}
        className="m-0 list-none space-y-0.5 p-0 pl-4"
      >
        {children}
      </ul>
    </li>
  );
}

const navLinkClassName =
  'relative flex min-h-11 items-center gap-3 lg:min-h-9 rounded-md px-3 text-sm font-medium text-foreground no-underline hover:bg-background/70 aria-[current]:bg-background aria-[current]:font-semibold aria-[current]:text-primary before:absolute before:left-1 before:size-1.5 before:rounded-full before:bg-koro-limon before:opacity-0 aria-[current]:before:opacity-100 group-data-[collapsed=true]/panel:justify-center group-data-[collapsed=true]/panel:px-0 [&_svg]:size-4 [&_svg]:shrink-0';

function NavLink({
  item,
  current,
  collapsed,
  grouped,
  onNavigate,
}: {
  item: PanelNavItem;
  current: 'page' | 'true' | undefined;
  collapsed: boolean;
  grouped: boolean;
  onNavigate?: () => void;
}) {
  const Icon = PANEL_ICONS[item.icon];
  const link = (
    <Link
      href={item.href}
      aria-current={current}
      className={cn(navLinkClassName, grouped && 'rounded-[14px] px-3.5 lg:min-h-11.5')}
      onClick={onNavigate}
    >
      <Icon aria-hidden="true" />
      <span
        className={cn(
          'min-w-0 flex-1 group-data-[collapsed=true]/panel:sr-only',
          !grouped && 'truncate',
        )}
      >
        {item.label}
      </span>
      {item.suspended ? (
        <CirclePauseIcon
          aria-hidden="true"
          className="absolute top-0 right-0 hidden rounded-full bg-background group-data-[collapsed=true]/panel:block"
        />
      ) : null}
      {item.count ? (
        <span
          className={cn(
            'rounded-full px-1.5 text-xs leading-5 font-semibold tabular-nums group-data-[collapsed=true]/panel:absolute group-data-[collapsed=true]/panel:-top-1 group-data-[collapsed=true]/panel:right-0',
            item.count.alert
              ? 'bg-destructive text-destructive-foreground'
              : 'bg-background text-muted-foreground',
          )}
        >
          {item.count.label ? (
            <>
              <span aria-hidden="true">{item.count.value}</span>
              <span className="sr-only"> {item.count.label}</span>
            </>
          ) : (
            item.count.value
          )}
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

/**
 * Üst çubuktaki konum: menü öğesi ve (ilk sekme değilse) sekmesi; 640 px altında yer dar, yalnız sonuncusu. Adın
 * sığmadığı yerde (telefonda şirketin beş düğmesi) "E…" gibi kırpılmaz, hiç çizilmez; ad sayfa başlığında zaten var.
 * Ayrı gezinme bölgesi değil, düz metin.
 */
function Crumbs({
  location,
  homeTitle,
}: {
  location: PanelLocation | undefined;
  homeTitle?: string;
}) {
  if (!location) return <span className="min-w-0 flex-1" />;
  const { item, tab } = location;
  if (homeTitle && item.exact)
    return (
      <span className="min-w-0 flex-1 text-sm font-semibold text-muted-foreground">
        {homeTitle}
      </span>
    );
  const showTab = tab && tab.href !== item.href;
  return (
    <div className="@container/konum min-w-0 flex-1">
      <p className="my-0 hidden min-w-0 items-center gap-1.5 truncate text-sm text-muted-foreground @min-[6rem]/konum:flex">
        <Link
          href={item.href}
          className={cn(
            'truncate text-muted-foreground no-underline hover:underline',
            showTab && 'max-sm:hidden',
          )}
        >
          {item.label}
        </Link>
        {showTab ? (
          <>
            <span aria-hidden="true" className="max-sm:hidden">
              /
            </span>
            <span className="truncate font-medium text-foreground">{tab.label}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}
