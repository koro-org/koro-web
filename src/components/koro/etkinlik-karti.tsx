import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PublicImage } from '@/features/public/components/public-image';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { sameDay } from './dates';
import { type EtkinlikKaynagi, KaynakRozeti } from './kaynak';
import { KirpmaKapak } from './kirpma-kapak';
import { TakvimYapragi } from './takvim-yapragi';

/**
 * Etkinlik kartının görünüm modeli (WEB-097). Koro etkinliği ve otomatik toplanan etkinlik **aynı** modelle çizilir
 * (07 Ç-4): fark yalnız `kind: 'imported'` + `source` (kartta düz metin kaynak rozeti). Eşleme fonksiyonları kendi
 * alanında yazılır (`features/events` → `EventCardView`, `features/imported-events` → `ImportedEventView`); kart DTO
 * görmez. Alan yoksa satır yok (07 ilke 6): `place`, `organizer`, `image` isteğe bağlıdır.
 */
export type EtkinlikKartiVerisi = {
  /** Kararlı kimlik (liste anahtarı, yedek kapak tohumu). */
  id: string;
  kind: 'koro' | 'imported';
  /** Ayrıntı sayfası (`eventPath` ya da toplanan etkinlik yolu). */
  href: string;
  title: string;
  /** Başlangıç anı (ISO). */
  startsAt: string;
  /** Tüm gün: saat yazılmaz. */
  allDay?: boolean;
  /** Gösterim saat dilimi (Go `display_timezone`; toplanan etkinlikte Europe/Istanbul). */
  timeZone: string;
  /** Düzenleyen: "Sky Lab · YTÜ"; logo kalıcı public medya adresi (`publicMediaUrl`'den geçmiş). */
  organizer?: { name: string; university?: string; logoUrl?: string };
  /** Yer metni ("Davutpaşa, B-Blok"). Çevrim içi etkinlikte `online`. */
  place?: string;
  online?: boolean;
  /** Afiş ya da kapak: kalıcı public medya adresi. Kare çerçevede kırpılmadan (`object-contain`) gösterilir (Q-84). */
  imageUrl?: string;
  /** Afiş yoksa yedek kapağın kadraj tohumu (kulüp kimliği ya da kategori); verilmezse `id`. */
  coverSeed?: string;
  /** Yedek kapaktaki çip (07 Ç-14: kulüp adı); verilmezse düzenleyen adı. */
  coverLabel?: string;
  cancelled?: boolean;
  free?: boolean;
  /** Kalan yer (Go'nun verdiği sayı; web hesaplamaz). */
  spotsLeft?: number;
  /** Koro'ya eklenme anı ("Yeni" rozeti ve "3 sa önce eklendi"). */
  addedAt?: string;
  /** Yalnız `kind: 'imported'`ta gösterilir. */
  source?: EtkinlikKaynagi;
};

/** Kartın tek rozeti, öncelik sırasıyla (07 §8.1): İptal > Bugün > Son 5 yer > Ücretsiz > Yeni. */
export type EtkinlikRozeti =
  | { kind: 'cancelled' }
  | { kind: 'today' }
  | { kind: 'lastSpots'; count: number }
  | { kind: 'free' }
  | { kind: 'new' };

export const LAST_SPOTS_THRESHOLD = 5;
/** "Yeni": son 48 saatte eklenen (koro-design `EtkinlikSatiri` `--yeni`). */
export const NEW_WINDOW_MS = 48 * 3_600_000;

/**
 * Rozet seçimi (saf). Zamana bağlı rozetler (Bugün, Yeni) yalnız `now` verilince hesaplanır: önbelleğe giren çizimde
 * saat yoksa bayat "Bugün" yazılmaz.
 */
export function etkinlikRozeti(
  event: Pick<
    EtkinlikKartiVerisi,
    'cancelled' | 'startsAt' | 'timeZone' | 'spotsLeft' | 'free' | 'addedAt'
  >,
  now?: Date | number,
): EtkinlikRozeti | undefined {
  if (event.cancelled) return { kind: 'cancelled' };
  if (now !== undefined && sameDay(event.startsAt, now, event.timeZone)) return { kind: 'today' };
  const spots = event.spotsLeft;
  if (spots !== undefined && spots > 0 && spots <= LAST_SPOTS_THRESHOLD) {
    return { kind: 'lastSpots', count: spots };
  }
  if (event.free) return { kind: 'free' };
  if (now !== undefined && event.addedAt) {
    const age = new Date(now).getTime() - new Date(event.addedAt).getTime();
    if (age >= 0 && age < NEW_WINDOW_MS) return { kind: 'new' };
  }
  return undefined;
}

export type EtkinlikKartiDuzeni = 'responsive' | 'vertical' | 'horizontal';

/**
 * Düzen sınıfları. `responsive` (varsayılan, liste ızgarası): < 640 px yatay kart (görsel solda, 07 §4.1), üstünde
 * dikey kart. `vertical`: yatay şerit ("Bu hafta"), `horizontal`: dar sütun.
 */
const LAYOUT: Record<
  EtkinlikKartiDuzeni,
  {
    root: string;
    cover: string;
    body: string;
    leaf: string;
    inlineDate: string;
    badge: string;
    coverLabel: string;
  }
> = {
  vertical: {
    root: 'flex-col',
    cover: 'w-full',
    body: 'px-4 pb-4',
    leaf: 'mb-1 -mt-[39px]',
    inlineDate: 'hidden',
    badge: 'left-3 top-3 px-3 py-1 text-sm',
    coverLabel: '',
  },
  horizontal: {
    root: 'flex-row items-start gap-3 p-3',
    cover: 'w-24 shrink-0 rounded-2xl',
    body: 'pr-10',
    leaf: 'hidden',
    inlineDate: '',
    badge: 'left-1.5 top-1.5 px-2 py-0.5 text-xs',
    coverLabel: 'hidden',
  },
  responsive: {
    root: 'flex-row items-start gap-3 p-3 sm:flex-col sm:items-stretch sm:gap-0 sm:p-0',
    cover: 'w-24 shrink-0 rounded-2xl sm:w-full sm:rounded-none',
    body: 'pr-10 sm:px-4 sm:pb-4',
    leaf: 'hidden sm:mb-1 sm:-mt-[39px] sm:inline-flex',
    inlineDate: 'sm:hidden',
    badge: 'left-1.5 top-1.5 px-2 py-0.5 text-xs sm:left-3 sm:top-3 sm:px-3 sm:py-1 sm:text-sm',
    coverLabel: 'hidden sm:block',
  },
};

/**
 * Etkinlik kartı (07 Ç-1, Ç-14, §4.1). Kartın tamamı tıklanır: başlık bağlantısı `::after` ile kartı kaplar (tek odak
 * durağı, ekran okuyucu tek bağlantı okur). Kartta düğme yok; yalnız `save` yuvası (kaydet simgesi, `KaydetDugmesi`)
 * bağlantının üst katmanında kardeş öğe olarak durur. Görsel kare çerçevede, afiş kırpılmadan (`object-contain`,
 * kenarda `muted` zemin); afiş yoksa `KirpmaKapak`. Kaynak rozeti yalnız toplanan etkinlikte, sağ altta düz metin.
 */
export function EtkinlikKarti({
  event,
  layout = 'responsive',
  headingLevel = 3,
  now,
  showAdded = false,
  save,
  className,
}: {
  event: EtkinlikKartiVerisi;
  layout?: EtkinlikKartiDuzeni;
  headingLevel?: 2 | 3 | 4;
  /** Zamana bağlı rozetler ve "eklendi" metni için şimdiki an; verilmezse bunlar çizilmez. */
  now?: Date | number;
  /** "3 sa önce eklendi" satırı ("Yeni eklenenler" şeridi; `addedAt` ve `now` gerekir). */
  showAdded?: boolean;
  /** Kaydet simgesi (istemci bileşeni). Uç yokken verilmez. */
  save?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('koro.event');
  const format = useFormatter();
  const l = LAYOUT[layout];
  const Heading = (['h2', 'h3', 'h4'] as const)[headingLevel - 2]!;
  const start = new Date(event.startsAt);
  const { timeZone } = event;
  const badge = etkinlikRozeti(event, now);
  const organizer = event.organizer;
  const place = event.online ? t('online') : event.place;
  const source = event.kind === 'imported' ? event.source : undefined;
  const added =
    showAdded && now !== undefined && event.addedAt
      ? t('added', { time: format.relativeTime(new Date(event.addedAt), now) })
      : undefined;

  return (
    <article
      data-slot="etkinlik-karti"
      data-kind={event.kind}
      className={cn(
        'relative flex min-w-0 overflow-hidden rounded-koro-kart border bg-card text-card-foreground transition-colors hover:border-primary/40',
        'has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring',
        l.root,
        className,
      )}
    >
      <div className={cn('relative aspect-square overflow-hidden bg-muted', l.cover)}>
        {event.imageUrl ? (
          <PublicImage src={event.imageUrl} alt="" className="size-full object-contain" />
        ) : (
          <KirpmaKapak
            fill
            decorative
            seed={event.coverSeed ?? event.id}
            label={event.coverLabel ?? organizer?.name}
            labelClassName={l.coverLabel}
          />
        )}
        {badge ? (
          <span
            data-slot="etkinlik-rozeti"
            className={cn(
              'absolute rounded-full font-semibold',
              badge.kind === 'cancelled'
                ? 'bg-destructive text-destructive-foreground'
                : 'bg-koro-gece text-koro-gece-ustu',
              l.badge,
            )}
          >
            {badge.kind === 'lastSpots'
              ? t('badges.lastSpots', { count: badge.count })
              : t(`badges.${badge.kind}`)}
          </span>
        ) : null}
      </div>

      <div className={cn('flex min-w-0 flex-1 flex-col gap-1', l.body)}>
        <TakvimYapragi
          date={start}
          timeZone={timeZone}
          framed
          className={cn('self-start', l.leaf)}
        />
        <Heading className="my-0 line-clamp-2 text-base leading-snug font-bold sm:text-lg sm:leading-6">
          <Link
            href={event.href}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </Heading>
        <p className="text-sm font-medium tabular-nums">
          <time dateTime={event.startsAt}>
            {format.dateTime(start, { weekday: 'short', timeZone })}
            <span className={l.inlineDate}>
              {' '}
              {format.dateTime(start, { day: 'numeric', month: 'short', timeZone })}
            </span>
            {' · '}
            {event.allDay
              ? t('allDay')
              : format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone })}
          </time>
        </p>
        {organizer ? (
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            {organizer.logoUrl ? (
              <PublicImage
                src={organizer.logoUrl}
                alt=""
                className="size-4 shrink-0 rounded-sm object-cover"
              />
            ) : null}
            <span className="truncate">
              {organizer.university
                ? `${organizer.name} · ${organizer.university}`
                : organizer.name}
            </span>
          </p>
        ) : null}
        {place ? <p className="truncate text-sm text-muted-foreground">{place}</p> : null}
        {added || source ? (
          <div className="mt-auto flex items-end justify-between gap-2 pt-1">
            {added ? <span className="text-xs text-muted-foreground">{added}</span> : <span />}
            {source ? <KaynakRozeti source={source} className="text-xs" /> : null}
          </div>
        ) : null}
      </div>

      {save ? <div className="absolute top-2 right-2 z-10">{save}</div> : null}
    </article>
  );
}
