import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { labelOr } from '@/features/public/labels';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { EventCardView } from '../view';
import { EventTime } from './event-time';

/**
 * Etkinlik kartları (liste sayfası, kulüp sayfası, paneldeki öneriler). `extra` kartın altına ek satır koyar (ör.
 * öneri gerekçesi rozeti); yalnız sunucu bileşeninden verilir.
 */
export async function EventCardList({
  events,
  headingLevel = 2,
  extra,
}: {
  events: EventCardView[];
  headingLevel?: 2 | 3 | 4;
  extra?: (event: EventCardView) => ReactNode;
}) {
  const categories = await getTranslations('events.categories');
  const H = (['h2', 'h3', 'h4'] as const)[headingLevel - 2]!;
  return (
    <CardList columns={2}>
      {events.map((e) => (
        <CardListItem key={e.eventId}>
          <article className="flex min-w-0 flex-col gap-1">
            <H className="my-0 text-lg">
              <Link href={eventPath(e.eventId, e.slug)}>{e.title}</Link>
            </H>
            <p className="text-sm font-medium">
              <EventTime value={e.startsAt} timeZone={e.timeZone} />
            </p>
            <p className="text-sm text-muted-foreground">
              {e.organizer.name} · {labelOr(categories, e.category)}
            </p>
            {e.summary ? <p className="mt-1 text-sm">{e.summary}</p> : null}
            {extra?.(e)}
          </article>
        </CardListItem>
      ))}
    </CardList>
  );
}
