import { getTranslations } from 'next-intl/server';

import type { DatePreset } from '@/components/koro/dates';
import { FilterBar, type FilterField } from '@/components/koro/filter-bar';
import {
  CATEGORY_PARAM,
  CITY_PARAM,
  CLUB_PARAM,
  FORMAT_PARAM,
  FROM_PARAM,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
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

/**
 * Etkinlik keşfinin filtre çubuğu (koro-design S1 `koro-fb`; WEB-098 → WEB-109): arama · Tüm üniversiteler ▾ · Tüm
 * kategoriler ▾ (satır içi, JS açıkken seçim hemen uygulanır) · "Filtre" penceresi (üniversite, kategori, biçim, şehir,
 * başlangıç ve bitiş tarihi) · tarih çipleri (Tümü · Bugün · Yarın · Hafta sonu). Üst çubuğun altında yapışkan. Tarih
 * çipi seçiliyken gün alanları boş gelir; elle gün girilirse çip kalkar.
 */
export async function EventFilterForm({
  filters,
  preset,
  locale,
}: {
  filters: EventFilters;
  preset?: DatePreset;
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
  const fields: FilterField[] = [
    ...(universities.length > 0
      ? [
          {
            kind: 'select' as const,
            name: UNIVERSITY_PARAM,
            label: t('university'),
            allLabel: t('allUniversities'),
            value: filters.university_id,
            options: universities,
          },
        ]
      : []),
    {
      kind: 'select',
      name: CATEGORY_PARAM,
      label: tEvents('category'),
      allLabel: tEvents('allCategories'),
      value: filters.category,
      options: EVENT_CATEGORIES.map((value) => ({ value, label: tCategories(value) })),
    },
  ];
  const more: FilterField[] = [
    // Katalog okunamasa da adresteki okul süzgeci ve temizleme bağlantısı kaybolmasın.
    ...(universities.length === 0 && filters.university_id
      ? [
          {
            kind: 'select' as const,
            name: UNIVERSITY_PARAM,
            label: t('university'),
            value: filters.university_id,
            options: [],
            hidden: true,
          },
        ]
      : []),
    {
      kind: 'select',
      name: FORMAT_PARAM,
      label: tEvents('format'),
      value: filters.format,
      radio: true,
      options: EVENT_FORMATS.map((value) => ({ value, label: tFormats(value) })),
    },
    {
      kind: 'text',
      name: CITY_PARAM,
      label: tPublic('city'),
      value: filters.city,
      maxLength: listEventsQueryCityMax,
    },
    {
      kind: 'text',
      name: CLUB_PARAM,
      label: t('club'),
      value: filters.club,
      // S1 penceresinde yok: kulüp sayfasından gelen süzgeç korunur, çipte kaldırılır.
      hidden: true,
      maxLength: listEventsQueryQMax,
    },
    {
      kind: 'date',
      name: FROM_PARAM,
      label: t('fromDate'),
      value: preset ? undefined : filters.starts_from,
    },
    {
      kind: 'date',
      name: TO_PARAM,
      label: t('toDate'),
      value: preset ? undefined : filters.starts_to,
    },
  ];
  return (
    <FilterBar
      path={EVENTS_PATH}
      search={{
        name: SEARCH_PARAM,
        label: tEvents('searchLabel'),
        placeholder: tEvents('searchPlaceholder'),
        value: filters.q,
        minLength: SEARCH_MIN_LENGTH,
        maxLength: listEventsQueryQMax,
      }}
      fields={fields}
      more={more}
      dates={{
        value: preset,
        all: true,
        presets: preset === 'bu-hafta' ? undefined : ['bugun', 'yarin', 'hafta-sonu'],
      }}
      sticky
    />
  );
}
