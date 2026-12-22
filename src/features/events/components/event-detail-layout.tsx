import { ArrowLeftIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { EventMedia, POSTER_FRAME, STRIP_HEIGHT } from './event-detail-parts';

/**
 * Etkinlik ayrıntı şablonu (koro-design S1 `koro-detay`; 07 §4.2 "D", WEB-099 → WEB-109). Koro etkinliği ve toplanan
 * etkinlik aynı iskeleti kullanır, yalnız yuvalar değişir.
 *
 * - **≥ 768 px iki sütun (9:10):** solda görsel ve altında gövde (Hakkında, Konum, Düzenleyen; aralarında çizgi); sağda
 *   bilgi sütunu (1024 px üstünde yapışkan): kategori hapı, takvim yaprağı + başlık (`h1`), kulüp satırı, olgular
 *   (tarih, yer), kayıt kartı (yalnız ≥ 1024 px: tek birincil eylem + tek satır), ikincil düğmeler (Paylaş, Takvime ekle).
 * - **< 768 px tek sütun:** görsel · bilgi · gövde.
 * - **< 1024 px:** kayıt kartının yerine sayfanın altına sabit **eylem çubuğu** (S1 `koro-kayit-cubugu`: solda kısa
 *   tarih ve tek satır, sağda birincil düğme). Bu sayfada telefon alt menüsü gizlenir (`globals.css`,
 *   `data-koro-eylem-cubugu`).
 *
 * Birincil eylem iki yerde çizilir (kart ve çubuk), ama her genişlikte yalnız biri görünür (`display: none`;
 * erişilebilirlik ağacında tek düğme). DOM sırası okuma sırasıdır: başlık (`h1`) görselden önce (görsel süstür, odak
 * almaz; dar ekranda ızgaranın ilk satırına alınır). Belge parça parça gelir ve bilgi görselden önce çizilebilir: dar
 * ekranda `before:` öğesi görselin yerini aynı ölçüyle tutar, görsel gelince bilgi aşağı kaymaz (WEB-213).
 */
export function EventDetailLayout({
  back,
  category,
  date,
  title,
  organizer,
  facts,
  media,
  card,
  cardLabel,
  bar,
  secondary,
  children,
  notice,
  head,
  cardAlways = false,
}: {
  /** Sayfanın başındaki geri bağlantısı ("← Etkinlikler"). */
  back: { href: string; label: string };
  /** Kategori hapı ("Atölye"). */
  category?: string;
  /** Başlığın yanındaki takvim yaprağı (başlangıç anı + saat dilimi). */
  date: { startsAt: string; timeZone: string };
  title: string;
  /** Başlığın altındaki kulüp satırı (amblem, ad, tik, üniversite). */
  organizer?: ReactNode;
  /** Olgular: tarih, yer. */
  facts: ReactNode;
  /** Kapak, afiş ya da yedek kapak (`EventMedia`). */
  media: ComponentProps<typeof EventMedia>;
  /** Kayıt kartının içi (≥ 1024 px). */
  card: ReactNode;
  /** Kayıt kartının ekran okuyucu başlığı ("Etkinlik kaydı"). */
  cardLabel: string;
  /**
   * Eylem çubuğu (< 1024 px): kısa tarih; `action` kartla aynı yuva: birincil düğme (`data-slot="cta-action"`, sağda)
   * ve tek satır (`data-slot="cta-note"`, tarihin altında). Yoksa çubuk çizilmez (biten etkinlik).
   */
  bar?: { when: ReactNode; action?: ReactNode };
  /** Kartın altındaki ikincil düğmeler (paylaş, takvime ekle). */
  secondary?: ReactNode;
  /** Gövde bölümleri (`DetailSection`). */
  children?: ReactNode;
  /** Başlığın üstündeki hata iletisi (son yer doldu). */
  notice?: ReactNode;
  /** Sayfa başına girecek görünmez öğeler (JSON-LD). */
  head?: ReactNode;
  /**
   * Toplanan etkinlik (S1 `koro-toplanan__kart`): kart her genişlikte görünür, gölgesiz; birincil düğme yalnız 1024 px
   * üstünde (altında eylem çubuğunda).
   */
  cardAlways?: boolean;
}) {
  return (
    <main id="main" className="-mt-6 sm:-mt-8">
      {head}
      <p className="my-3">
        <Link
          href={back.href}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full text-[15px] font-semibold text-foreground no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4.5" />
          {back.label}
        </Link>
      </p>
      {notice}
      <article
        className={cn(
          "grid grid-cols-1 gap-6 max-md:before:col-start-1 max-md:before:row-start-1 max-md:before:content-['']",
          media.src ? POSTER_FRAME.before : STRIP_HEIGHT.before,
          'md:grid-cols-[minmax(0,9fr)_minmax(0,10fr)] md:items-start md:gap-x-8 md:gap-y-10 lg:gap-x-16',
        )}
      >
        <div className="flex min-w-0 flex-col gap-4 max-md:row-start-2 md:col-start-2 md:row-span-2 md:row-start-1 lg:sticky lg:top-(--s1-yapis)">
          <header className="flex min-w-0 flex-col gap-4">
            {category ? (
              <p className="m-0 flex">
                <span className="rounded-full bg-secondary px-3.5 py-1.5 text-sm leading-[18px] font-semibold text-secondary-foreground">
                  {category}
                </span>
              </p>
            ) : null}
            {/* 1024 px altında yaprak başlığın üstünde: başlık sütunun bütün enini alır, uzun kelime bölünmez (WEB-206). */}
            <div className="flex flex-col items-start gap-4 lg:flex-row">
              <TakvimYapragi
                date={date.startsAt}
                timeZone={date.timeZone}
                size="sm"
                className="mt-2 lg:mt-0 xl:mt-1"
              />
              <h1 className="m-0 min-w-0 text-[32px] leading-[38px] font-bold tracking-[-0.03em] text-balance break-words xl:text-5xl xl:leading-[52px] xl:tracking-[-0.035em]">
                {title}
              </h1>
            </div>
            {organizer}
            {facts}
          </header>
          {card ? (
            <section
              aria-label={cardLabel}
              data-slot="event-card"
              className={cn(
                'mt-2 mb-0 flex-col gap-3',
                cardAlways ? 'flex max-lg:[&_[data-slot=cta-action]]:hidden' : 'hidden lg:flex',
                '[&_[data-slot=cta-action]]:w-full [&_[data-slot=cta-action]>a]:min-h-14 [&_[data-slot=cta-action]>a]:w-full [&_[data-slot=cta-action]>a]:text-[17px] [&_[data-slot=cta-action]>button]:min-h-14 [&_[data-slot=cta-action]>button]:w-full [&_[data-slot=cta-action]>button]:text-[17px]',
              )}
            >
              {card}
            </section>
          ) : null}
          {secondary ? <div className="flex flex-wrap gap-2">{secondary}</div> : null}
        </div>
        <div
          data-slot="event-media"
          className={cn(
            'relative col-start-1 row-start-1 overflow-hidden rounded-koro-pano',
            "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--s1-kapak-cizgi)] after:content-['']",
          )}
        >
          <EventMedia {...media} />
        </div>
        {children ? (
          <div className="flex min-w-0 flex-col max-md:row-start-3 md:col-start-1 md:row-start-2 [&>*+*]:mt-8 [&>*+*]:border-t [&>*+*]:pt-8">
            {children}
          </div>
        ) : null}
      </article>
      {bar ? (
        <div
          data-koro-eylem-cubugu=""
          className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-30 rounded-full bg-card py-2 pr-2 pl-5 shadow-[var(--golge-katman),inset_0_0_0_1px_var(--border)] sm:right-auto sm:left-1/2 sm:w-[min(560px,calc(100%-2*var(--kenar)))] sm:-translate-x-1/2 lg:hidden"
        >
          <div
            className={cn(
              'grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-[13px] leading-[18px] text-muted-foreground',
              '[&_[data-slot=cta-note]]:col-start-1 [&_[data-slot=cta-note]]:row-start-2 [&_[data-slot=cta-note]]:text-[13px] [&_[data-slot=cta-note]]:leading-[18px]',
              '[&_[data-slot=cta-action]]:col-start-2 [&_[data-slot=cta-action]]:row-span-2 [&_[data-slot=cta-action]]:row-start-1',
              '[&_[data-slot=cta-extra]]:hidden [&_[data-slot=cta-status]]:hidden',
            )}
          >
            <strong className="col-start-1 row-start-1 block text-[15px] leading-5 text-foreground tabular-nums">
              {bar.when}
            </strong>
            {bar.action}
          </div>
        </div>
      ) : null}
    </main>
  );
}

/** Gövde bölümü (S1 `koro-detay__bolum`): 22 px başlık; bölümler arasında çizgi (şablon verir). */
export function DetailSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mb-0">
      <h2 id={id} className="mt-0 mb-3 text-[22px] leading-7 font-bold tracking-[-0.015em]">
        {title}
      </h2>
      {children}
    </section>
  );
}
