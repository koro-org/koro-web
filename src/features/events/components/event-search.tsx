'use client';

import { useFormatter, useTranslations } from 'next-intl';

import {
  ItemSearch,
  SEARCH_PAGE_SIZE,
  SEARCH_Q_MIN,
  type SearchPage,
} from '@/components/item-search';
import type { EventCardDTO } from '@/lib/api/generated/model';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';

/**
 * Public etkinlik araması (gönderinin etkinlik paylaşımı WEB-022 ve şirket segmentinin etkinlik boyutu WEB-046): ortak
 * `ItemSearch` (WEB-052) üstünde `listEvents` `q`'su; satırda düzenleyen ve başlangıç (etkinliğin saat diliminde).
 * Hangi sonucun seçilebildiğini çağıran Go'nun bayrağıyla söyler (`pickable`).
 */
export type EventSearchRow = {
  value: string;
  title: string;
  org?: string;
  startsAt: string;
  timeZone: string;
  pickable: boolean;
};

export type EventSearchPage = SearchPage<EventSearchRow>;

export const EVENT_SEARCH_PAGE_SIZE = SEARCH_PAGE_SIZE;

export function toEventSearchRow(
  e: Pick<EventCardDTO, 'event_id' | 'title' | 'org' | 'starts_at' | 'display_timezone'>,
  pickable: boolean,
): EventSearchRow {
  return {
    value: e.event_id,
    title: e.title,
    org: e.org.name,
    startsAt: e.starts_at,
    timeZone: e.display_timezone,
    pickable,
  };
}

export function EventSearch({
  search,
  onPick,
  title,
  intro,
  empty,
  unavailable,
  compact,
}: {
  search: EventSearchPage;
  onPick: (row: EventSearchRow) => void;
  title: string;
  intro: string;
  empty: string;
  /** Seçilemeyen sonucun yanındaki not. */
  unavailable: string;
  compact?: boolean;
}) {
  const t = useTranslations('eventSearch');
  const format = useFormatter();
  return (
    <ItemSearch
      search={search}
      onPick={onPick}
      title={title}
      intro={intro}
      empty={empty}
      unavailable={unavailable}
      compact={compact}
      query={{
        label: t('q'),
        hint: t('qHint', { min: SEARCH_Q_MIN, max: listEventsQueryQMax }),
        max: listEventsQueryQMax,
      }}
      renderRow={(row) => (
        <>
          {t('result', { title: row.title, org: row.org ?? '' })} ·{' '}
          <time dateTime={row.startsAt}>
            {format.dateTime(new Date(row.startsAt), {
              dateStyle: 'long',
              timeStyle: 'short',
              timeZone: row.timeZone,
            })}
          </time>
        </>
      )}
      pickLabel={(row) => t('pickLabel', { title: row.title, org: row.org ?? '' })}
    />
  );
}
