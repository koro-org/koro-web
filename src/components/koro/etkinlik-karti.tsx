import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PublicImage } from '@/features/public/components/public-image';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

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
  /** Sürmekte olan etkinliğin bitiş anı (ISO). Toplanan kayıtta olmayabilir. */
  endsAt?: string;
  /** Gün listesinde önceki günden süren etkinlik. */
  ongoing?: boolean;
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

/**
 * Kartın rozeti (S1): yalnız "İptal edildi". Prototipin liste kartında rozet yok; iptal durumu kaybolmasın diye kapağın
 * sol üstünde kalır. "Ücretsiz", "Son N yer" yazılmaz (koro-design `teslim/AGENTS.md` metin kuralı).
 */
export type EtkinlikRozeti = { kind: 'cancelled' };

export function etkinlikRozeti(
  event: Pick<EtkinlikKartiVerisi, 'cancelled'>,
): EtkinlikRozeti | undefined {
  return event.cancelled ? { kind: 'cancelled' } : undefined;
}

/**
 * Düzen. `responsive` (varsayılan, S1 `koro-etkinlik--liste`): 640 px altında 96 px kare kapak solda, metin sağda;
 * üstünde kapak üstte, metin altta. `vertical`: her genişlikte kapak üstte. `horizontal`: her genişlikte 96 px kapak
 * solda.
 */
export type EtkinlikKartiDuzeni = 'responsive' | 'vertical' | 'horizontal';

/**
 * Zaman satırı. `yaprak` (varsayılan): küçük takvim yaprağı + "Pazartesi · 18:30" (dar ekranda "Pzt"); kulüp, öneri
 * ve kampüs kartları. `saat`: yalnız saat, vurgu renginde; gün başlıklı listede (gün zaten başlıkta yazar).
 */
export type EtkinlikKartiZamani = 'yaprak' | 'saat';

const LAYOUT: Record<
  EtkinlikKartiDuzeni,
  { root: string; cover: string; body: string; label: string }
> = {
  responsive: {
    root: 'flex-col max-sm:grid max-sm:grid-cols-[96px_minmax(0,1fr)] max-sm:items-start max-sm:gap-3',
    cover: 'max-sm:rounded-2xl',
    body: 'max-sm:p-0 [&>[data-slot=zaman]]:max-sm:mt-0',
    label: 'max-sm:hidden',
  },
  vertical: { root: 'flex-col', cover: '', body: '', label: '' },
  horizontal: {
    root: 'grid grid-cols-[96px_minmax(0,1fr)] items-start gap-3',
    cover: 'rounded-2xl',
    body: 'p-0 [&>[data-slot=zaman]]:mt-0',
    label: 'hidden',
  },
};

/**
 * Etkinlik kartı (koro-design S1 `koro-etkinlik--liste`; WEB-109). Zeminsiz kart: kare, köşeli kapak (afiş kırpılmadan,
 * `object-contain`; yoksa `KirpmaKapak` ve sol altta kulüp çipi), altında zaman, başlık (iki satır), "Kulüp · Üniversite"
 * ve tek satır yer + kaynak (yalnız toplanan etkinlikte, düz metin). Kartın tamamı tıklanır: başlık bağlantısı `::after`
 * ile kartı kaplar (tek odak durağı); odak halkası kartın çevresinde. Kartta düğme yok; yalnız `save` yuvası üst
 * katmanda. Koro etkinliği ve toplanan etkinlik aynı kartla (07 Ç-4).
 */
export function EtkinlikKarti({
  event,
  layout = 'responsive',
  time = 'yaprak',
  headingLevel = 3,
  now,
  showAdded = false,
  reason,
  save,
  className,
}: {
  event: EtkinlikKartiVerisi;
  layout?: EtkinlikKartiDuzeni;
  time?: EtkinlikKartiZamani;
  headingLevel?: 2 | 3 | 4;
  /** "3 sa önce eklendi" satırı için şimdiki an. */
  now?: Date | number;
  /** "3 sa önce eklendi" satırı ("Yeni eklenenler"; `addedAt` ve `now` gerekir). */
  showAdded?: boolean;
  /** Öneri gerekçesi (S1 `koro-oneri-nedeni`; "Takip ettiğin kulüp"): kartın altında açık mavi hap. */
  reason?: string;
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
  const badge = etkinlikRozeti(event);
  const organizer = event.organizer;
  const place = event.online ? t('online') : event.place;
  const source = event.kind === 'imported' ? event.source : undefined;
  const added =
    showAdded && now !== undefined && event.addedAt
      ? t('added', { time: format.relativeTime(new Date(event.addedAt), now) })
      : undefined;
  const clock = event.allDay
    ? t('allDay')
    : format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone });

  return (
    <article
      data-slot="etkinlik-karti"
      data-kind={event.kind}
      className={cn(
        'relative flex min-w-0 rounded-koro-kart text-foreground',
        'has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-4 has-[[data-card-link]:focus-visible]:outline-ring',
        l.root,
        className,
      )}
    >
      <div
        className={cn(
          'relative aspect-square overflow-hidden rounded-koro-kart bg-secondary',
          "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--s1-kapak-cizgi)] after:content-['']",
          l.cover,
        )}
      >
        {event.imageUrl ? (
          <PublicImage src={event.imageUrl} alt="" className="size-full object-contain" />
        ) : (
          <KirpmaKapak
            fill
            tonZemin
            decorative
            seed={event.coverSeed ?? event.id}
            label={event.coverLabel ?? organizer?.name}
            labelClassName={cn('bottom-3.5 left-3.5', l.label)}
          />
        )}
        {badge ? (
          <span
            data-slot="etkinlik-rozeti"
            className="absolute top-3 left-3 z-[1] rounded-full bg-destructive px-3 py-1 text-sm font-semibold text-destructive-foreground max-sm:top-1.5 max-sm:left-1.5 max-sm:px-2 max-sm:text-xs"
          >
            {t(`badges.${badge.kind}`)}
          </span>
        ) : null}
      </div>

      <div className={cn('flex min-w-0 flex-1 flex-col gap-1.5 px-0.5 pt-3', l.body)}>
        <p data-slot="zaman" className="m-0 mt-1.5 flex items-center gap-3">
          {time === 'yaprak' ? <TakvimYapragi date={start} timeZone={timeZone} size="sm" /> : null}
          <time
            dateTime={event.startsAt}
            className={cn(
              'text-[15px] leading-5 tabular-nums',
              time === 'saat' ? 'font-bold text-primary' : 'font-semibold',
            )}
          >
            {time === 'yaprak' ? (
              <>
                <span className="max-sm:hidden">
                  {format.dateTime(start, { weekday: 'long', timeZone })}
                </span>
                <span className="sm:hidden">
                  {format.dateTime(start, { weekday: 'short', timeZone })}
                </span>
                {' · '}
              </>
            ) : null}
            {event.ongoing ? t('ongoing') : clock}
          </time>
        </p>
        <Heading className="my-0 mt-0.5 line-clamp-2 text-lg leading-6 font-bold tracking-[-0.01em]">
          <Link
            href={event.href}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </Heading>
        {organizer ? (
          <p className="m-0 text-sm leading-5 text-muted-foreground">
            {organizer.university ? `${organizer.name} · ${organizer.university}` : organizer.name}
          </p>
        ) : null}
        {place || source || added ? (
          <p className="m-0 flex items-baseline justify-between gap-3 text-sm leading-5 text-muted-foreground">
            {place ? <span className="min-w-0 truncate">{place}</span> : <span />}
            {source ? (
              <KaynakRozeti source={source} className="shrink-0 text-[13px] font-medium" />
            ) : null}
          </p>
        ) : null}
        {added ? <p className="m-0 text-xs text-muted-foreground">{added}</p> : null}
        {reason ? (
          <p className="m-0 mt-0.5 self-start rounded-full bg-secondary px-2.5 py-0.75 text-[13px] leading-[18px] font-semibold text-secondary-foreground">
            {reason}
          </p>
        ) : null}
      </div>

      {save ? <div className="absolute top-2 right-2 z-10">{save}</div> : null}
    </article>
  );
}
