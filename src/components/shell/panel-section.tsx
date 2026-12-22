'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { createContext, type ReactNode, useContext } from 'react';

import { baglantiClassName, BaslikSatiri } from '@/components/koro/panel/baslik-satiri';
import { focusOnMount } from '@/components/forms/focus';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import {
  detailTab,
  isCurrentPage,
  locate,
  type NavUrl,
  pageTab,
  type PanelLocation,
  type PanelNav,
} from './panel-nav';

/**
 * Panel kabuğunun bölüm parçaları (WEB-166): geçerli adres (`Located`), sayfa başlığı ve sekme şeridi
 * (`PanelSectionHeading`). Kabuk (`PanelShell`) gezinme verisini `PanelNavContext` ile verir; kabuk dışında (birim
 * testi, site sayfası) bağlam yoktur ve başlık düz çizilir. Şeridi yalnız başlık çizer: başlıksız sekme sayfası olmaz.
 */
export const PanelNavContext = createContext<PanelNav | null>(null);

/**
 * Geçerli adres (yol + sorgu). Çevresinde `Suspense` yoktur (WEB-189): panel istek anında çizilir (kök layout
 * `connection()`), sorgu her zaman bellidir. Sınır olsaydı sunucu akışı sınırın içini ayrı gönderirdi: menü, başlık ve
 * sekmeler önce sorgusuz yedekle ("Bekleyen" yerine "Üyeler" seçili) çizilir, sonra sökülüp yenileri takılırdı.
 */
export function Located({ children }: { children: (url: NavUrl) => ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams();
  return children({ pathname, search });
}

/**
 * Öğenin sekme şeridi (koro-design v1.2 `p2-ust-sekmeler`, alt çizgili): sekme sayfasında ve ayrıntısında. Bölümle aynı
 * adı taşıyan ilk sekme "Tümü" yazılır (WEB-200: "Duyurular" altında "Duyurular" tekrar etmez). Yalnız şeritte: menü
 * verisinde sekmenin adı değişmez, konum ve ⌘K araması bölümün adını gösterir.
 */
function SectionTabs({
  location,
  active,
  detail,
}: {
  location: PanelLocation;
  active: string;
  detail: boolean;
}) {
  const t = useTranslations('panel');
  const { item } = location;
  return (
    <LinkTabs
      label={item.label}
      value={active}
      current={detail ? 'true' : 'page'}
      section
      className="mb-0"
      items={(item.tabs ?? []).map((tab, index) => ({
        value: tab.key,
        href: tab.href,
        label: index === 0 && tab.label === item.label ? t('allTab') : tab.label,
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
  /** Kaydın kendi başlığının yanındaki çip (`BaslikSatiri`). */
  cip?: ReactNode;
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
 * olmayan sekme arasında şerit oynamaz.
 *
 * Kurum panelinde sekmenin altındaki ayrıntı sayfasında (paket, sipariş, aday; WEB-196) bölüm adı ve şerit
 * listedekiyle aynı yerdedir; bölüm adı burada düz metindir, h1 altındaki kaydın başlığıdır (`children`, `geri`,
 * `sag`). `children` yoksa (yükleniyor hâli) yalnız bölüm adı ve şerit kalır. Öteki her durumda (oluşturma formu, sekmesiz sayfa, `boy` verilen
 * alt sayfa) yalnız sayfanın kendi başlığı. Yetki kararı yok: menü verisi zaten rol ipucuyla süzülmüş gelir.
 */
export function PanelSectionHeading(props: PanelSectionHeadingProps) {
  const nav = useContext(PanelNavContext);
  if (!nav) return <OwnHeading {...props} />;
  return (
    <Located>
      {(url) => {
        const location = locate(nav, url);
        const active = pageTab(url, location);
        if (location && active) {
          return <SectionHeading location={location} active={active.key} {...props} />;
        }
        // Yönetim panelinde (gruplu menü) yok: kayıt ayrıntısında karar ilk ekranda kalır (`admin-application.spec.ts`).
        const parent = props.boy || nav.grouped ? undefined : detailTab(url, location);
        return (
          <>
            {location && parent ? (
              <SectionHeading detail location={location} active={parent.key} />
            ) : null}
            <OwnHeading {...props} />
          </>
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
  detail = false,
}: PanelSectionHeadingProps & {
  location: PanelLocation;
  active: string;
  /** Ayrıntı sayfası: h1 kaydın başlığıdır, bölüm adı düz metin. */
  detail?: boolean;
}) {
  const Title = detail ? 'p' : 'h1';
  return (
    <div
      data-slot="bolum-basligi"
      className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-6 sm:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-h-11 items-center gap-1 lg:min-h-9">
        <Title id={id} data-slot="bolum-adi" className="m-0 panel-baslik-1">
          <HeadingText focus={focus}>{sectionTitle(location)}</HeadingText>
        </Title>
        {yardim}
      </div>
      <div className="min-w-0 sm:col-span-2 sm:row-start-2">
        <SectionTabs location={location} active={active} detail={detail} />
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
  cip,
  geri,
  ozet,
  id,
  focus,
  boy,
}: PanelSectionHeadingProps) {
  if (children === undefined || children === null) return null;
  if (boy === 'gizli') return <h1 className="sr-only">{children}</h1>;
  const heading = (
    <BaslikSatiri id={id} sag={sag} yardim={yardim} cip={cip} kucuk={boy === 'kucuk'}>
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
          location && (pageTab(url, location) || isCurrentPage(url, location.item.href));
        return children(onPage ? sectionTitle(location) : undefined);
      }}
    </Located>
  );
}
