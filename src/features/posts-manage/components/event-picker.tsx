'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';

import { SelectField } from '@/components/forms/fields';
import {
  EVENT_SEARCH_PAGE_SIZE,
  EventSearch,
  type EventSearchRow,
  toEventSearchRow,
} from '@/features/events/components/event-search';
import { listEvents } from '@/lib/api/generated/endpoints/events/events';
import type { CursorPage } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';

import {
  canShareEvent,
  type EventOption,
  isShareableEvent,
  mergeEventOptions,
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
async function searchPage(
  orgId: string,
  q: string,
  cursor?: string,
): Promise<CursorPage<EventSearchRow>> {
  const page = okData(
    await listEvents({ q, limit: EVENT_SEARCH_PAGE_SIZE, ...(cursor ? { cursor } : {}) }),
  );
  return {
    items: page.items
      .filter(isShareableEvent)
      .map((e) => toEventSearchRow(e, canShareEvent(e, orgId))),
    next_cursor: page.next_cursor,
  };
}

export function EventPicker({ orgId, events }: { orgId: string; events: readonly EventOption[] }) {
  const t = useTranslations('postsManage.form');
  const tSearch = useTranslations('postsManage.form.eventSearch');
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
        search={(q, cursor) => searchPage(orgId, q, cursor)}
        title={tSearch('title')}
        intro={tSearch('intro')}
        empty={tSearch('empty')}
        unavailable={tSearch('notShareable')}
        onPick={(row) => {
          pending.current = row.value;
          setPicked((list) => mergeEventOptions(list, [toOption(row)]));
        }}
      />
    </fieldset>
  );
}

const toOption = ({ value, title, org }: EventSearchRow): EventOption => ({ value, title, org });
