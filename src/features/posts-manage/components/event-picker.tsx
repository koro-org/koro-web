'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';

import { SelectField } from '@/components/forms/fields';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { listEvents } from '@/lib/api/generated/endpoints/events/events';
import type { EventCardDTO } from '@/lib/api/generated/model';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import {
  canShareEvent,
  type EventOption,
  isShareableEvent,
  mergeEventOptions,
  toEventOption,
} from '../post-form-model';

/**
 * Etkinlik paylaşımının etkinlik seçimi (WEB-011; Q-24, 2026-10-26: kulüp başka kuruluşların public etkinliklerini de
 * paylaşabilir). Liste: sayfanın verdiği kulübün kendi yayımlanmış public etkinlikleri + aramadan seçilenler; her
 * seçenekte ve seçimin altında düzenleyen kuruluş görünür. Arama public etkinlik listesidir (`listEvents` `q`:
 * kişisel olmayan metin, Go'nun izin listesinde; ham istek fonksiyonu, sorgu önbelleği yok), yalnız düğmeyle ya da
 * Enter'la; arama kutusu gönderi formunun alanı değildir (gövdeye girmez, iç içe form yok). Kural Go'da: yayımlanmış
 * public etkinlik, hassas kulübün ya da hassas kategorinin etkinliğini yalnız kendi kuruluşu paylaşır (422
 * `body.event_id` → alan hatası). Aramada başka kuruluşun etkinliği Go'nun `shareable_by_others` bayrağıyla işaretlenir
 * (BE-133; `canShareEvent`): paylaşılamayan sonuç görünür ama seçilemez (nedeni yazılır); kulübün kendi etkinliğine
 * bayrak uygulanmaz.
 */
const SEARCH_PAGE_SIZE = 20;
const Q_MIN = 2;

type SearchRow = EventOption & { startsAt: string; timeZone: string; shareable: boolean };

function toSearchRow(e: EventCardDTO, orgId: string): SearchRow {
  return {
    ...toEventOption(e),
    startsAt: e.starts_at,
    timeZone: e.display_timezone,
    shareable: canShareEvent(e, orgId),
  };
}

async function searchPage(
  orgId: string,
  q: string,
  cursor?: string,
): Promise<CursorPage<SearchRow>> {
  const page = okData(
    await listEvents({ q, limit: SEARCH_PAGE_SIZE, ...(cursor ? { cursor } : {}) }),
  );
  return {
    items: page.items.filter(isShareableEvent).map((e) => toSearchRow(e, orgId)),
    next_cursor: page.next_cursor,
  };
}

/** Arama metninin ön denetimi (sözleşme: 2–100 karakter); ileti çeviri anahtarı. */
function queryError(text: string): string | undefined {
  if (text.length === 0) return FORM_ERROR_KEYS.required;
  if (text.length < Q_MIN) return FORM_ERROR_KEYS.tooShort;
  if (text.length > listEventsQueryQMax) return FORM_ERROR_KEYS.tooLong;
  return undefined;
}

export function EventPicker({ orgId, events }: { orgId: string; events: readonly EventOption[] }) {
  const t = useTranslations('postsManage.form');
  const { setValue } = useFormContext();
  const selected = useWatch({ name: 'event_id' }) as string;
  const [picked, setPicked] = useState<EventOption[]>([]);
  const pending = useRef<string>(undefined);
  const options = useMemo(() => mergeEventOptions(events, picked), [events, picked]);

  // Seçilen etkinliğin seçeneği çizildikten sonra değer verilir (yoksa `<select>` boş görünür).
  useEffect(() => {
    if (!pending.current) return;
    setValue('event_id', pending.current, { shouldDirty: true, shouldValidate: true });
    pending.current = undefined;
  }, [options, setValue]);

  const label = (o: EventOption) =>
    o.org ? t('eventOption', { title: o.title, org: o.org }) : o.title;
  const choice = options.find((o) => o.value === selected);
  return (
    <fieldset>
      <legend>{t('eventGroup')}</legend>
      {events.length === 0 ? <p>{t('noEvents')}</p> : null}
      <SelectField
        name="event_id"
        options={options.map((o) => ({ value: o.value, label: label(o) }))}
        empty={t('chooseEvent')}
        hint={t('eventHint')}
      />
      <p role="status">
        {choice
          ? choice.org
            ? t('chosenEvent', { title: choice.title, org: choice.org })
            : t('chosenEventNoOrg', { title: choice.title })
          : null}
      </p>
      <EventSearch
        orgId={orgId}
        onPick={(row) => {
          pending.current = row.value;
          setPicked((list) => mergeEventOptions(list, [toOption(row)]));
        }}
      />
    </fieldset>
  );
}

const toOption = ({ value, title, org }: SearchRow): EventOption => ({ value, title, org });

type Search = { q: string; first: CursorPage<SearchRow>; generation: number };

/** Public etkinlik araması: metin ve sonuçlar yalnız bileşen belleğinde (adres, geçmiş, sorgu önbelleği yok). */
function EventSearch({ orgId, onPick }: { orgId: string; onPick: (row: SearchRow) => void }) {
  const t = useTranslations('postsManage.form.eventSearch');
  const { tk, has } = useKeyTranslator();
  const id = useId();
  const [q, setQ] = useState('');
  const [errorKey, setErrorKey] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState<Search>();

  const run = async () => {
    if (busy) return;
    const text = q.trim();
    const invalid = queryError(text);
    setErrorKey(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const first = await searchPage(orgId, text);
      setSearch((s) => ({ q: text, first, generation: (s?.generation ?? 0) + 1 }));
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
      <p id={`${id}-title`}>{t('title')}</p>
      <p>{t('intro')}</p>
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
          // Enter gönderi formunu göndermez, aramayı yapar.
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
        {search ? (
          <SearchResults
            key={search.generation}
            orgId={orgId}
            q={search.q}
            first={search.first}
            onPick={onPick}
          />
        ) : null}
      </div>
    </div>
  );
}

function SearchResults({
  orgId,
  q,
  first,
  onPick,
}: {
  orgId: string;
  q: string;
  first: CursorPage<SearchRow>;
  onPick: (row: SearchRow) => void;
}) {
  const t = useTranslations('postsManage.form.eventSearch');
  const format = useFormatter();
  const pages = useCursorPages<SearchRow>(first, async (cursor) => ({
    status: 200,
    data: await searchPage(orgId, q, cursor),
  }));
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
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
            {row.shareable ? (
              <button
                type="button"
                aria-label={t('pickLabel', { title: row.title, org: row.org ?? '' })}
                onClick={() => onPick(row)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('pick')}
              </button>
            ) : (
              <span>{t('notShareable')}</span>
            )}
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
