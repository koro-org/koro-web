import { getTranslations } from 'next-intl/server';

import { ListFilterForm } from '@/features/public/components/list-filter-form';
import {
  CATEGORY_PARAM,
  CITY_PARAM,
  CLUB_PARAM,
  FORMAT_PARAM,
  FROM_PARAM,
  TO_PARAM,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import { EVENTS_PATH } from '@/features/public/paths';
import { universityFilterOptions } from '@/features/public/university-filter';
import type { Locale } from '@/i18n/routing';
import {
  listEventsQueryCityMax,
  listEventsQueryQMax,
} from '@/lib/api/generated/zod/events/events.zod';

import { EVENT_CATEGORIES, EVENT_FORMATS, type EventFilters } from '../filters';

/** Etkinlik listesi süzgeci: tarih, kategori, biçim, kulüp, üniversite, şehir (SR §8, BA §6.3). */
export async function EventFilterForm({
  filters,
  locale,
}: {
  filters: EventFilters;
  locale: Locale;
}) {
  const [t, tEvents, tCategories, tFormats, tPublic, universities] = await Promise.all([
    getTranslations('public.filters'),
    getTranslations('events'),
    getTranslations('events.categories'),
    getTranslations('events.formats'),
    getTranslations('public'),
    universityFilterOptions(locale),
  ]);
  return (
    <ListFilterForm
      path={EVENTS_PATH}
      searchLabel={t('searchEvents')}
      query={filters.q}
      queryMaxLength={listEventsQueryQMax}
      fields={[
        {
          kind: 'select',
          name: CATEGORY_PARAM,
          label: tEvents('category'),
          value: filters.category,
          options: EVENT_CATEGORIES.map((value) => ({ value, label: tCategories(value) })),
        },
        {
          kind: 'select',
          name: FORMAT_PARAM,
          label: tEvents('format'),
          value: filters.format,
          options: EVENT_FORMATS.map((value) => ({ value, label: tFormats(value) })),
        },
        {
          kind: 'text',
          name: CITY_PARAM,
          label: tPublic('city'),
          value: filters.city,
          maxLength: listEventsQueryCityMax,
        },
        ...(universities.length > 0
          ? [
              {
                kind: 'select' as const,
                name: UNIVERSITY_PARAM,
                label: t('university'),
                value: filters.university_id,
                options: universities,
              },
            ]
          : []),
        {
          kind: 'text',
          name: CLUB_PARAM,
          label: t('club'),
          value: filters.club,
          maxLength: listEventsQueryQMax,
        },
        { kind: 'date', name: FROM_PARAM, label: t('from'), value: filters.starts_from },
        { kind: 'date', name: TO_PARAM, label: t('to'), value: filters.starts_to },
      ]}
    />
  );
}
