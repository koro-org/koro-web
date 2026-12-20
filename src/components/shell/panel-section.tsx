'use client';

import { useSearchParams } from 'next/navigation';
import { createContext, type ReactNode, Suspense, useContext } from 'react';

import { BaslikSatiri } from '@/components/koro/panel/baslik-satiri';
import { focusOnMount } from '@/components/forms/focus';
import { LinkTabs } from '@/components/ui/link-tabs';
import { usePathname } from '@/i18n/navigation';

import { isCurrentPage, locate, type NavUrl, type PanelLocation, type PanelNav } from './panel-nav';

/**
 * Panel kabuğunun bölüm parçaları (WEB-166): geçerli adres (`Located`), öğenin sekme şeridi (`SectionTabs`) ve sayfa
 * başlığının bölüm kipi (`PanelSectionHeading`). Kabuk (`PanelShell`) gezinme verisini `PanelNavContext` ile verir;
 * kabuk dışında (birim testi, site sayfası) bağlam yoktur ve başlık düz çizilir.
 */
export const PanelNavContext = createContext<PanelNav | null>(null);

const EMPTY_SEARCH = { get: () => null };

/**
 * Geçerli adres (yol + sorgu). Sorgu `useSearchParams` ile okunur; ön çizimde (prerender) sorgu yoksa `Suspense`
 * yedeği yalnız yolla çizer, böylece kabuk sorgu yüzünden düşmez.
 */
export function Located({ children }: { children: (url: NavUrl) => ReactNode }) {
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
 * Konum bir sekme sayfasının kendisiyse o sekme (alt ayrıntı sayfasında, ör. `/siparisler/<id>`, yok). Seçili sekme
 * `locate`'in seçtiğidir: aynı yolda sorgulu sekme ("Bekleyen" = `uyeler?durum=pending`) sorgusuzdan önce gelir.
 */
function activeTab(location: PanelLocation | undefined, url: NavUrl) {
  const tabs = location?.item.tabs;
  if (!location || !tabs || tabs.length < 2) return undefined;
  return tabs.find((tab) => tab === location.tab && isCurrentPage(url, tab.href));
}

/**
 * Öğenin sekme şeridi: yalnız sekme sayfalarından birinin kendisindeyken. `section`: bölüm başlığının altındaki şerit
 * (koro-design v1.2 `p2-ust-sekmeler`: alt çizgili); yoksa kabuğun içerik üstündeki şeridi (limon nokta).
 */
export function SectionTabs({
  location,
  url,
  section = false,
}: {
  location: PanelLocation | undefined;
  url: NavUrl;
  section?: boolean;
}) {
  const active = activeTab(location, url);
  if (!location || !active) return null;
  return (
    <LinkTabs
      label={location.item.label}
      value={active.key}
      section={section}
      {...(section ? { className: 'mb-0' } : {})}
      items={(location.item.tabs ?? []).map((tab) => ({
        value: tab.key,
        href: tab.href,
        label: tab.label,
      }))}
    />
  );
}

/**
 * Bölüm kipinde kendi başlığını `PanelBaslik` ile çizmeyen sekme sayfası (403, askıdaki öğrenci verisi) için sekme
 * şeridi: kabuk bölüm kipinde şeridi çizmez, bu ekranlarda da öteki sekmelere geçilebilsin. Bölüm kipi kapalıysa
 * (kulüp, yönetim) şerit zaten kabukta, burada hiçbir şey çizilmez.
 */
export function PanelSectionTabs() {
  const nav = useContext(PanelNavContext);
  if (!nav?.sectionHeading) return null;
  return (
    <Located>{(url) => <SectionTabs location={locate(nav, url)} url={url} section />}</Located>
  );
}

export type PanelSectionHeadingProps = {
  /** Sayfanın kendi başlığı: bölüm kipinde değilken (kulüp, yönetim, ayrıntı sayfası) h1 budur. */
  children?: ReactNode;
  sag?: ReactNode;
  id?: string;
  /** İlk görünüşte başlığa odak (rota hata hâli: yeni içeriği duyurur). */
  focus?: boolean;
};

/**
 * Sayfa başlığı (`PanelBaslik`'in istemci yarısı). Kabuk bölüm başlığı kipindeyse (`PanelNav.sectionHeading`; şirket
 * paneli, koro-design v1.2 `baslikSatiri('Sponsorluk')` + `sayfaSekmeleri`) ve adres öğenin bir sekme sayfasıysa h1
 * öğenin adıdır ("Sponsorluk", "Duyurular", "Keşif") ve sekme şeridi başlığın altındadır; sayfanın kendi adı seçili
 * sekmede ve belge başlığında kalır. Öteki her durumda sayfanın kendi başlığı (`children`); `children` yoksa (yükleniyor
 * hâli) hiçbir şey. Yetki kararı yok: menü verisi zaten rol ipucuyla süzülmüş gelir.
 */
export function PanelSectionHeading(props: PanelSectionHeadingProps) {
  const nav = useContext(PanelNavContext);
  if (!nav?.sectionHeading) return <OwnHeading {...props} />;
  return <Located>{(url) => <SectionHeading nav={nav} url={url} {...props} />}</Located>;
}

function SectionHeading({
  nav,
  url,
  ...props
}: PanelSectionHeadingProps & { nav: PanelNav; url: NavUrl }) {
  const location = locate(nav, url);
  if (!location || !activeTab(location, url)) return <OwnHeading {...props} />;
  return (
    <>
      <OwnHeading {...props}>{location.item.title ?? location.item.label}</OwnHeading>
      <SectionTabs location={location} url={url} section />
    </>
  );
}

function OwnHeading({ children, sag, id, focus = false }: PanelSectionHeadingProps) {
  if (children === undefined || children === null) return null;
  return (
    <BaslikSatiri id={id} sag={sag}>
      {focus ? (
        <span ref={focusOnMount} tabIndex={-1} className="outline-none">
          {children}
        </span>
      ) : (
        children
      )}
    </BaslikSatiri>
  );
}
