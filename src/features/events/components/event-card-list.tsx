import { getTranslations } from 'next-intl/server';

import { labelOr } from '@/features/public/labels';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { EventCardView } from '../view';
import { EventTime } from './event-time';

/** Etkinlik kartları (liste sayfası, kulüp sayfası). */
export async function EventCardList({
  events,
  headingLevel = 2,
}: {
  events: EventCardView[];
  headingLevel?: 2 | 3;
}) {
  const categories = await getTranslations('events.categories');
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <ul>
      {events.map((e) => (
        <li key={e.eventId}>
          <article>
            <H>
              <Link href={eventPath(e.eventId, e.slug)}>{e.title}</Link>
            </H>
            <p>
              <EventTime value={e.startsAt} timeZone={e.timeZone} />
            </p>
            <p>
              {e.organizer.name} · {labelOr(categories, e.category)}
            </p>
            {e.summary ? <p>{e.summary}</p> : null}
          </article>
        </li>
      ))}
    </ul>
  );
}
