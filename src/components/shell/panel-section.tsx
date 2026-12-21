'use client';

import { useSearchParams } from 'next/navigation';
import { createContext, type ReactNode, Suspense, useContext } from 'react';

import { baglantiClassName, BaslikSatiri } from '@/components/koro/panel/baslik-satiri';
import { focusOnMount } from '@/components/forms/focus';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { isCurrentPage, locate, type NavUrl, type PanelLocation, type PanelNav } from './panel-nav';

/**
 * Panel kabuğunun bölüm parçaları (WEB-166): geçerli adres (`Located`), sayfa başlığı ve sekme şeridi
 * (`PanelSectionHeading`). Kabuk (`PanelShell`) gezinme verisini `PanelNavContext` ile verir; kabuk dışında (birim
 * testi, site sayfası) bağlam yoktur ve başlık düz çizilir. Şeridi yalnız başlık çizer: başlıksız sekme sayfası olmaz.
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
 * Sekmenin `match` yolu da sekme sayfasıdır (Haklar'ın Kullanım görünümü).
 */
function activeTab(location: PanelLocation | undefined, url: NavUrl) {
  const tabs = location?.item.tabs;
  if (!location || !tabs || tabs.length < 2) return undefined;
  return tabs.find(
    (tab) =>
      tab === location.tab &&
      (isCurrentPage(url, tab.href) || (tab.match ?? []).includes(url.pathname)),
  );
}

/** Öğenin sekme şeridi (koro-design v1.2 `p2-ust-sekmeler`, alt çizgili): yalnız sekme sayfalarından birindeyken. */
function SectionTabs({ location, active }: { location: PanelLocation; active: string }) {
  return (
    <LinkTabs
      label={location.item.label}
      value={active}
      section
      className="mb-0"
      items={(location.item.tabs ?? []).map((tab) => ({
        value: tab.key,
        href: tab.href,
        label: tab.label,
      }))}
    />
  );
}

export type PanelSectionHeadingProps = {
  /** Sayfanın kendi başlığı: sekmesiz sayfada (ayrıntı, form, tek sayfalık öğe) h1 budur. */
  children?: ReactNode;
  /** Sayfanın eylemleri: geniş ekranda başlığın sağında, dar ekranda (sekmeli sayfada) şeridin altında. */
  sag?: ReactNode;
  /** Başlığın yanında duran küçük simge (sayfa açıklaması); her genişlikte başlık satırında. */
  yardim?: ReactNode;
  /** Ayrıntı sayfasında başlığın üstündeki dönüş bağlantısı ("Faturalara dön"). */
  geri?: { href: string; label: string };
  /** Kısa özet satırı: başlığın, sekmeli sayfada şeridin altında. */
  ozet?: ReactNode;
  id?: string;
  /** İlk görünüşte başlığa odak (rota hata hâli: yeni içeriği duyurur). */
  focus?: boolean;
  /** Üstünde kaydın kendi başlığı duran alt sayfa (etkinlik yönetimi): bölüm boyunda ya da görünmez. */
  boy?: 'kucuk' | 'gizli';
};

/**
 * Sayfa başlığı (`PanelBaslik`'in istemci yarısı). Dört panelde de sıra aynıdır (WEB-166, WEB-193): sayfa başlığı →
 * sekmeler → içerik. Adres bir sekme sayfasıysa h1 bölümün adıdır ("Ayarlar", "Sponsorluk") ve sekme değişince
 * değişmez; sayfanın kendi adı seçili sekmede ve belge başlığında kalır. Satır yüksekliği sabittir: eylemi olan ve
 * olmayan sekme arasında şerit oynamaz. Öteki her durumda sayfanın kendi başlığı (`children`); `children` yoksa
 * (yükleniyor hâli) hiçbir şey. Yetki kararı yok: menü verisi zaten rol ipucuyla süzülmüş gelir.
 */
export function PanelSectionHeading(props: PanelSectionHeadingProps) {
  const nav = useContext(PanelNavContext);
  if (!nav) return <OwnHeading {...props} />;
  return (
    <Located>
      {(url) => {
        const location = locate(nav, url);
        const active = activeTab(location, url);
        return location && active ? (
          <SectionHeading location={location} active={active.key} {...props} />
        ) : (
          <OwnHeading {...props} />
        );
      }}
    </Located>
  );
}

function SectionHeading({
  location,
  active,
  sag,
  yardim,
  ozet,
  id,
  focus,
}: PanelSectionHeadingProps & { location: PanelLocation; active: string }) {
  return (
    <div
      data-slot="bolum-basligi"
      className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-6 sm:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-h-11 items-center gap-1 lg:min-h-9">
        <h1 id={id} className="m-0 panel-baslik-1">
          <HeadingText focus={focus}>{sectionTitle(location)}</HeadingText>
        </h1>
        {yardim}
      </div>
      <div className="min-w-0 sm:col-span-2 sm:row-start-2">
        <SectionTabs location={location} active={active} />
      </div>
      {sag ? (
        <div className="flex flex-wrap items-center gap-3 sm:col-start-2 sm:row-start-1">{sag}</div>
      ) : null}
      {ozet ? <div className="sm:col-span-2">{ozet}</div> : null}
    </div>
  );
}

function OwnHeading({
  children,
  sag,
  yardim,
  geri,
  ozet,
  id,
  focus,
  boy,
}: PanelSectionHeadingProps) {
  if (children === undefined || children === null) return null;
  if (boy === 'gizli') return <h1 className="sr-only">{children}</h1>;
  const heading = (
    <BaslikSatiri id={id} sag={sag} yardim={yardim} kucuk={boy === 'kucuk'}>
      <HeadingText focus={focus}>{children}</HeadingText>
    </BaslikSatiri>
  );
  if (!ozet && !geri) return heading;
  return (
    <div className="flex flex-col gap-2">
      {geri ? (
        <Link href={geri.href} className={cn(baglantiClassName, 'self-start')}>
          {geri.label}
        </Link>
      ) : null}
      {heading}
      {ozet}
    </div>
  );
}

function HeadingText({ focus = false, children }: { focus?: boolean; children: ReactNode }) {
  if (!focus) return children;
  return (
    <span ref={focusOnMount} tabIndex={-1} className="outline-none">
      {children}
    </span>
  );
}

function sectionTitle({ item }: PanelLocation) {
  return item.title ?? item.label;
}

/**
 * Durum ekranının (erişim yok, bulunamadı) sayfa başlığı: menüdeki sayfada öğenin adı (sekmeliyse şeritle birlikte),
 * menüde olmayan adreste `undefined` (o zaman h1 durumun kendisidir).
 */
export function PanelPageName({ children }: { children: (name: string | undefined) => ReactNode }) {
  const nav = useContext(PanelNavContext);
  if (!nav) return children(undefined);
  return (
    <Located>
      {(url) => {
        const location = locate(nav, url);
        const onPage =
          location && (activeTab(location, url) || isCurrentPage(url, location.item.href));
        return children(onPage ? sectionTitle(location) : undefined);
      }}
    </Located>
  );
}
