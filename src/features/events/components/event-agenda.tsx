import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import {
  EtkinlikKarti,
  type EtkinlikKartiDuzeni,
  type EtkinlikKartiVerisi,
  type EtkinlikKartiZamani,
} from '@/components/koro/etkinlik-karti';
import { gunEtiketleri, yarin } from '@/components/koro/hafta-cipleri';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { buttonVariants } from '@/components/ui/button';
import { CLUBS_PATH, EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { AGENDA_TIME_ZONE, type AgendaDay } from '../agenda';
import { AgendaList } from './agenda-list';

/**
 * Kart ızgarası (koro-design S1 `koro-sayfa-izgara`): ≥1024 dört sütun, 640–1023 iki, dar ekranda tek sütun yatay kart.
 */
export function EventGrid({
  events,
  headingLevel = 3,
  layout,
  time,
  now,
  label,
  reasons,
  className,
}: {
  events: readonly EtkinlikKartiVerisi[];
  /** Kart başına öneri gerekçesi (aynı sırayla; "Senin için"). */
  reasons?: readonly string[];
  headingLevel?: 2 | 3 | 4;
  layout?: EtkinlikKartiDuzeni;
  time?: EtkinlikKartiZamani;
  /** "Eklendi" satırı için şimdiki an. */
  now?: number;
  /** Listenin adı (gün başlığının kimliği: `aria-labelledby`). */
  label?: { labelledBy: string };
  className?: string;
}) {
  return (
    <ul
      aria-labelledby={label?.labelledBy}
      className={cn(
        'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4 [&>li]:min-w-0',
        className,
      )}
    >
      {events.map((event, i) => (
        <li key={`${event.kind}:${event.id}`} className="flex min-w-0">
          <EtkinlikKarti
            event={event}
            reason={reasons?.[i]}
            headingLevel={headingLevel}
            layout={layout}
            time={time}
            now={now}
            className="w-full"
          />
        </li>
      ))}
    </ul>
  );
}

/** Gün başlığı: "Bugün" + "Çarşamba, 2 Aralık"; "Yarın" + "Perşembe, 3 Aralık"; ötekiler "Cuma" + "4 Aralık". */
async function dayTitle(day: string, today: string): Promise<{ title: string; sub: string }> {
  const [format, tDates, t] = await Promise.all([
    getFormatter(),
    getTranslations('public.filters.dates'),
    getTranslations('events.agenda'),
  ]);
  // Gün öğlen UTC'de, UTC'de biçimlenir: saat dilimi farkı günü kaydırmaz.
  const date = new Date(`${day}T12:00:00Z`);
  const weekday = format.dateTime(date, { weekday: 'long', timeZone: 'UTC' });
  const dayMonth = format.dateTime(date, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  if (day === today || day === yarin(today)) {
    return {
      title: tDates(day === today ? 'today' : 'tomorrow'),
      sub: t('day', { weekday, date: dayMonth }),
    };
  }
  return { title: weekday, sub: dayMonth };
}

/**
 * Gün listesi (koro-design S1 `koro-hafta__gunler`; ana sayfa "Bu hafta", etkinlikler, kampüs sayfası). Her gün: yapışkan
 * yaprak (takvim yaprağı + gün adı + tarih; 1024 px üstünde solda 184 px sütun, sayısıyla) ve o günün kart ızgarası
 * (kartta yalnız saat; 1024 px üstünde üç sütun). Gün öğesi yerinde süzen çipler için `data-gun` taşır (`HaftaCipleri`). Gün başlığı `h2` ya da
 * bölüm içindeyse `h3`; kart başlığı bir alt düzey.
 */
export async function EventDays({
  days,
  today,
  headingLevel = 2,
  sticky = 'cubuk',
  idPrefix = 'gun',
  className,
}: {
  days: readonly AgendaDay[];
  today: string;
  headingLevel?: 2 | 3;
  /** Yaprağın yapıştığı yer: üst çubuğun altı ya da (etkinlikler) filtre çubuğunun altı. */
  sticky?: 'cubuk' | 'filtre';
  idPrefix?: string;
  className?: string;
}) {
  const [titles, t] = await Promise.all([
    Promise.all(days.map(({ day }) => dayTitle(day, today))),
    getTranslations('events.agenda'),
  ]);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <AgendaList className={cn('m-0 flex list-none flex-col gap-8 p-0', className)}>
      {days.map(({ day, events }, i) => {
        const id = `${idPrefix}-${day}`;
        const title = titles[i]!;
        return (
          <li
            key={day}
            data-gun={gunEtiketleri(day, today, AGENDA_TIME_ZONE).join(' ')}
            className={cn(
              'flex flex-col lg:grid lg:grid-cols-[184px_minmax(0,1fr)] lg:gap-x-8',
              'lg:border-t lg:pt-8',
              sticky === 'filtre' &&
                'scroll-mt-[calc(var(--ust-cubuk-yukseklik)+var(--site-filtre))] lg:first:border-t-0 lg:first:pt-0',
            )}
          >
            <div
              data-slot="agenda-day"
              className={cn(
                'sticky z-[5] -mx-(--kenar) mb-4 flex items-center gap-4 bg-background px-(--kenar) pt-4 pb-3',
                '[@media(max-height:32rem)]:static',
                'lg:mx-0 lg:mb-0 lg:flex-col lg:items-start lg:self-start lg:bg-transparent lg:px-0 lg:pt-3 lg:pb-0',
                sticky === 'filtre'
                  ? 'top-[calc(var(--ust-cubuk-yukseklik)+var(--site-filtre))] lg:top-[calc(var(--ust-cubuk-yukseklik)+var(--site-filtre)+12px)]'
                  : 'top-(--ust-cubuk-yukseklik) lg:top-[calc(var(--ust-cubuk-yukseklik)+24px)]',
              )}
            >
              <TakvimYapragi date={`${day}T12:00:00Z`} timeZone="UTC" size="hafta" decorative />
              <Heading
                id={id}
                className="m-0 flex flex-col text-sm leading-5 font-normal text-muted-foreground"
              >
                <strong className="text-[22px] leading-7 font-bold tracking-[-0.015em] text-foreground lg:text-[28px] lg:leading-8 lg:tracking-[-0.02em]">
                  {title.title}
                </strong>{' '}
                <span>{title.sub}</span>{' '}
                <span className="hidden lg:mt-2 lg:block">
                  {t('count', { count: events.length })}
                </span>
              </Heading>
            </div>
            <EventGrid
              events={events}
              headingLevel={headingLevel === 2 ? 3 : 4}
              time="saat"
              label={{ labelledBy: id }}
              // Gün listesinde 1024 üstü üç sütun (S1 `koro-hafta__izgara`; sol sütun 184 px yaprak).
              className="lg:grid-cols-3"
            />
          </li>
        );
      })}
    </AgendaList>
  );
}

/**
 * Etkinlik keşfinin listesi (07 §4.1 HL; WEB-098 → WEB-109 S1 `koro-hafta`): Koro ve toplanan etkinlikler aynı kartla,
 * gün gün. Liste boşsa tek cümle ve tek düğme (S1 `koro-bos`); `more` pencereyi uzatan "Daha fazla göster".
 */
export async function EventAgenda({
  days,
  today,
  more,
  filtered,
}: {
  days: readonly AgendaDay[];
  today: string;
  /** Sonraki pencerenin adresi; yoksa devam yok. */
  more?: { pathname: string; query: Record<string, string> };
  /** Adreste filtre var (boş durum "Filtreleri temizle" der). */
  filtered: boolean;
}) {
  const t = await getTranslations('events.agenda');
  const moreLink = more ? (
    <Link href={more} scroll={false} className={buttonVariants({ variant: 'secondary' })}>
      {t('more')}
    </Link>
  ) : null;

  if (days.length === 0) {
    let empty: { kind: 'start' | 'no-results'; title: string; action: ReactNode };
    if (moreLink) empty = { kind: 'no-results', title: t('emptyWindow'), action: moreLink };
    else if (filtered) {
      const tFilters = await getTranslations('public.filters');
      empty = {
        kind: 'no-results',
        title: t('noResults'),
        action: (
          <Link href={EVENTS_PATH} className={buttonVariants({ size: 'sm' })}>
            {tFilters('clear')}
          </Link>
        ),
      };
    } else {
      empty = {
        kind: 'start',
        title: t('empty'),
        action: (
          <Link href={CLUBS_PATH} className={buttonVariants({ size: 'sm' })}>
            {t('exploreClubs')}
          </Link>
        ),
      };
    }
    return <BosDurum kind={empty.kind} title={empty.title} action={empty.action} />;
  }

  return (
    <>
      <EventDays days={days} today={today} sticky="filtre" />
      {moreLink ? <p className="mt-8 mb-0 flex justify-center">{moreLink}</p> : null}
    </>
  );
}
