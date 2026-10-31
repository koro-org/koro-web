'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import type { EventCardDTO } from '@/lib/api/generated/model';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Public etkinlik araması (ortak parça; gönderinin etkinlik paylaşımı WEB-022 ve şirket segmentinin etkinlik boyutu
 * WEB-046). Arama `listEvents` `q`'sudur (kişisel olmayan metin, Go'nun izin listesinde; ham istek fonksiyonu, sorgu
 * önbelleği yok); metin ve sonuçlar yalnız bileşen belleğinde (adres, geçmiş yok). Yalnız düğmeyle ya da Enter'la;
 * arama kutusu çevreleyen formun alanı değildir (gövdeye girmez, iç içe form yok, Enter formu göndermez). Hangi sonucun
 * seçilebildiğini çağıran Go'nun bayrağıyla söyler (`pickable`); seçilemeyen sonuç görünür, nedeni yazılır.
 */
export type EventSearchRow = {
  value: string;
  title: string;
  org?: string;
  startsAt: string;
  timeZone: string;
  pickable: boolean;
};

export type EventSearchPage = (q: string, cursor?: string) => Promise<CursorPage<EventSearchRow>>;

export const EVENT_SEARCH_PAGE_SIZE = 20;
const Q_MIN = 2;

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

/** Arama metninin ön denetimi (sözleşme: 2–100 karakter); ileti çeviri anahtarı. */
function queryError(text: string): string | undefined {
  if (text.length === 0) return FORM_ERROR_KEYS.required;
  if (text.length < Q_MIN) return FORM_ERROR_KEYS.tooShort;
  if (text.length > listEventsQueryQMax) return FORM_ERROR_KEYS.tooLong;
  return undefined;
}

type Search = { q: string; first: CursorPage<EventSearchRow>; generation: number };

export function EventSearch({
  search,
  onPick,
  title,
  intro,
  empty,
  unavailable,
}: {
  search: EventSearchPage;
  onPick: (row: EventSearchRow) => void;
  title: string;
  intro: string;
  empty: string;
  /** Seçilemeyen sonucun yanındaki not. */
  unavailable: string;
}) {
  const t = useTranslations('eventSearch');
  const { tk, has } = useKeyTranslator();
  const id = useId();
  const [q, setQ] = useState('');
  const [errorKey, setErrorKey] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Search>();

  const run = async () => {
    if (busy) return;
    const text = q.trim();
    const invalid = queryError(text);
    setErrorKey(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const first = await search(text);
      setFound((s) => ({ q: text, first, generation: (s?.generation ?? 0) + 1 }));
    } catch (error) {
      setErrorKey(problemMessageKey(error, has));
    } finally {
      setBusy(false);
    }
  };

  const inputId = `${id}-q`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div role="search" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`}>{title}</p>
      <p>{intro}</p>
      <label htmlFor={inputId}>{t('q')}</label>
      <p id={hintId}>{t('qHint', { min: Q_MIN, max: listEventsQueryQMax })}</p>
      {errorKey ? <p id={errorId}>{tk(errorKey)}</p> : null}
      <input
        id={inputId}
        type="search"
        value={q}
        autoComplete="off"
        maxLength={listEventsQueryQMax}
        aria-invalid={errorKey ? true : undefined}
        aria-describedby={errorKey ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => setQ(event.target.value)}
        onKeyDown={(event) => {
          // Enter çevreleyen formu göndermez, aramayı yapar.
          if (event.key === 'Enter') {
            event.preventDefault();
            void run();
          }
        }}
      />{' '}
      <button
        type="button"
        onClick={() => void run()}
        aria-disabled={busy || undefined}
        className={buttonVariants({ variant: 'outline' })}
      >
        {busy ? t('searching') : t('submit')}
      </button>
      <div aria-live="polite">
        {found ? (
          <SearchResults
            key={found.generation}
            q={found.q}
            first={found.first}
            search={search}
            onPick={onPick}
            empty={empty}
            unavailable={unavailable}
          />
        ) : null}
      </div>
    </div>
  );
}

function SearchResults({
  q,
  first,
  search,
  onPick,
  empty,
  unavailable,
}: {
  q: string;
  first: CursorPage<EventSearchRow>;
  search: EventSearchPage;
  onPick: (row: EventSearchRow) => void;
  empty: string;
  unavailable: string;
}) {
  const t = useTranslations('eventSearch');
  const format = useFormatter();
  const pages = useCursorPages<EventSearchRow>(first, async (cursor) => ({
    status: 200,
    data: await search(q, cursor),
  }));
  if (pages.items.length === 0) return <EmptyState title={empty} />;
  return (
    <>
      <CardList>
        {pages.items.map((row) => (
          <CardListItem key={row.value}>
            {t('result', { title: row.title, org: row.org ?? '' })} ·{' '}
            <time dateTime={row.startsAt}>
              {format.dateTime(new Date(row.startsAt), {
                dateStyle: 'long',
                timeStyle: 'short',
                timeZone: row.timeZone,
              })}
            </time>{' '}
            {row.pickable ? (
              <button
                type="button"
                aria-label={t('pickLabel', { title: row.title, org: row.org ?? '' })}
                onClick={() => onPick(row)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('pick')}
              </button>
            ) : (
              <span>{unavailable}</span>
            )}
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
