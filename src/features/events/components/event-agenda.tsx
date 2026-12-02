import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { addDays } from '@/components/koro/dates';
import {
  EtkinlikKarti,
  type EtkinlikKartiDuzeni,
  type EtkinlikKartiVerisi,
} from '@/components/koro/etkinlik-karti';
import { buttonVariants } from '@/components/ui/button';
import { CLUBS_PATH, EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import type { AgendaDay } from '../agenda';

/** Kart ızgarası (07 §4.1): ≥1024 dört sütun, 640–1023 iki, dar ekranda tek sütun yatay kart. */
export function EventGrid({
  events,
  headingLevel = 3,
  layout,
  now,
  className,
}: {
  events: readonly EtkinlikKartiVerisi[];
  headingLevel?: 2 | 3 | 4;
  layout?: EtkinlikKartiDuzeni;
  /** Zamana bağlı rozetler ("Bugün", "Yeni"); gün başlıklı listede verilmez (başlık zaten söyler). */
  now?: number;
  className?: string;
}) {
  return (
    <ul
      className={cn(
        'mb-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4 [&>li]:min-w-0',
        className,
      )}
    >
      {events.map((event) => (
        <li key={`${event.kind}:${event.id}`} className="flex min-w-0">
          <EtkinlikKarti
            event={event}
            headingLevel={headingLevel}
            layout={layout}
            now={now}
            className="w-full"
          />
        </li>
      ))}
    </ul>
  );
}

/** Gün başlığı: "Bugün", "Yarın", ötekiler "Cumartesi, 6 Aralık" (gün YYYY-MM-DD, Türkiye takvimi). */
async function dayTitle(day: string, today: string): Promise<string> {
  if (day === today || day === addDays(today, 1)) {
    const t = await getTranslations('public.filters.dates');
    return t(day === today ? 'today' : 'tomorrow');
  }
  const [format, t] = await Promise.all([getFormatter(), getTranslations('events.agenda')]);
  // Gün öğlen UTC'de, UTC'de biçimlenir: saat dilimi farkı günü kaydırmaz.
  const date = new Date(`${day}T12:00:00Z`);
  return t('day', {
    weekday: format.dateTime(date, { weekday: 'long', timeZone: 'UTC' }),
    date: format.dateTime(date, { day: 'numeric', month: 'long', timeZone: 'UTC' }),
  });
}

/**
 * Gün başlıklı etkinlik listesi (07 §4.1 HL; WEB-098): Koro ve toplanan etkinlikler aynı kartla, gün başlığı `h2`,
 * kart başlığı `h3`. Liste boşsa tek cümle ve tek düğme (07 §4.10); `more` pencereyi uzatan "Daha fazla göster".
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
    <Link href={more} scroll={false} className={buttonVariants({ variant: 'outline' })}>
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
          <Link href={EVENTS_PATH} className={buttonVariants({ variant: 'outline' })}>
            {tFilters('clear')}
          </Link>
        ),
      };
    } else {
      empty = {
        kind: 'start',
        title: t('empty'),
        action: (
          <Link href={CLUBS_PATH} className={buttonVariants({ variant: 'outline' })}>
            {t('exploreClubs')}
          </Link>
        ),
      };
    }
    return <BosDurum kind={empty.kind} title={empty.title} action={empty.action} />;
  }

  const titles = await Promise.all(days.map(({ day }) => dayTitle(day, today)));
  return (
    <>
      {days.map(({ day, events }, i) => (
        <section key={day} aria-labelledby={`gun-${day}`} className="mb-8">
          <h2 id={`gun-${day}`} className="mb-3 text-xl sm:text-2xl">
            {titles[i]}
          </h2>
          <EventGrid events={events} />
        </section>
      ))}
      {moreLink ? <p className="flex justify-center">{moreLink}</p> : null}
    </>
  );
}
