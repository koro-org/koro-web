import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Etkinlik detay şablonu (07 §4.2 "D"; WEB-099). Koro etkinliği ve toplanan etkinlik aynı iskeleti kullanır, yalnız
 * yuvalar değişir.
 *
 * - **≥ 1024 px iki sütun:** solda (7/12) görsel ve gövde (Hakkında, Konum, Düzenleyen, sayfa sonu bağlantısı); sağda
 *   (5/12) yapışkan sütun: başlık, bilgi satırları, kayıt kartı (tek birincil eylem + tek satır), ikincil simgeler.
 * - **< 1024 px tek sütun:** görsel · başlık · bilgiler · gövde; altta **yapışkan çubuk** (solda kısa tarih, sağda
 *   birincil düğme; düğme yoksa durum satırı).
 *
 * Birincil eylem iki yerde çizilir (kart ve çubuk), ama her genişlikte yalnız biri görünür (`hidden lg:block` /
 * `lg:hidden` → `display: none`, erişilebilirlik ağacında tek düğme). Eylem açılıp form ya da sonuç gösterince
 * (`[data-expanded]`) yapışkanlık kalkar: uzun form ekrana sabitlenmez, akışta kendi yerinde açılır.
 *
 * DOM sırası okuma sırasıdır: başlık (`h1`) önce, görsel sonra (mobilde görsel `order` ile üste alınır; görsel odak
 * almaz). Mobil çubuk, oturum açıkken sitenin alt menüsünün (`[data-site-bottom-bar]`, WEB-094) üstünde durur.
 */
export function EventDetailLayout({
  title,
  facts,
  media,
  card,
  cardLabel,
  bar,
  secondary,
  children,
  footer,
  head,
}: {
  title: string;
  /** Başlığın altındaki bilgi satırları (düzenleyen, tarih, yer). */
  facts: ReactNode;
  /** Kapak, afiş ya da yedek kapak. */
  media: ReactNode;
  /** Kayıt kartının içi: birincil eylem ve altındaki tek satır (masaüstü). */
  card: ReactNode;
  /** Kayıt kartının ekran okuyucu başlığı ("Katılım"). */
  cardLabel: string;
  /** Mobil yapışkan çubuk: kısa tarih ve birincil eylem (ya da durum satırı). */
  bar: { when: string; action: ReactNode };
  /** Kartın altındaki ikincil simge eylemleri (paylaş, takvime ekle). */
  secondary?: ReactNode;
  /** Sol sütunun gövdesi (bölümler). */
  children?: ReactNode;
  /** Gövdenin sonu: "Bilgi hatalı mı? Bildir". */
  footer?: ReactNode;
  /** Sayfa başına girecek görünmez öğeler (JSON-LD). */
  head?: ReactNode;
}) {
  return (
    <main id="main">
      {head}
      <article className="grid gap-6 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-8">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1 lg:self-start lg:has-[[data-expanded]]:static">
          <header className="flex flex-col gap-3">
            <h1 className="m-0">{title}</h1>
            {facts}
          </header>
          <section
            aria-label={cardLabel}
            data-slot="event-card"
            className="hidden rounded-koro-kart border bg-card p-5 lg:flex lg:flex-col lg:gap-3 [&_[data-slot=cta-action]]:w-full [&_[data-slot=cta-action]>a]:w-full [&_[data-slot=cta-action]>button]:w-full"
          >
            {card}
          </section>
          {secondary ? <div className="flex flex-wrap items-center gap-1">{secondary}</div> : null}
        </div>
        <div className="-order-1 lg:order-none lg:col-span-7 lg:row-start-1">{media}</div>
        <div className="flex min-w-0 flex-col gap-8 lg:col-span-7 lg:row-start-2">
          {children}
          {footer ? <div className="text-sm text-muted-foreground">{footer}</div> : null}
        </div>
        <div
          data-slot="event-bar"
          className={cn(
            'sticky bottom-3 z-30 flex items-center justify-between gap-3 rounded-full border bg-card py-2 pr-2 pl-5 shadow-card lg:hidden',
            'max-md:[body:has([data-site-bottom-bar])_&]:bottom-[calc(var(--s1-alt-cubuk)+13px+env(safe-area-inset-bottom))]',
            '[&_[data-slot=cta-note]]:hidden',
            'has-[[data-expanded]]:static has-[[data-expanded]]:flex-col has-[[data-expanded]]:items-stretch has-[[data-expanded]]:rounded-koro-kart has-[[data-expanded]]:p-4 has-[[data-expanded]]:shadow-none has-[[data-expanded]]:[&>p]:hidden',
          )}
        >
          <p className="m-0 min-w-0 text-sm font-semibold tabular-nums">{bar.when}</p>
          {bar.action}
        </div>
      </article>
    </main>
  );
}
