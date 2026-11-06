import { getTranslations } from 'next-intl/server';

import { ListFilterForm } from '@/features/public/components/list-filter-form';
import { CATEGORY_PARAM, CLAIMED_PARAM, UNIVERSITY_PARAM } from '@/features/public/list-filters';
import { CLUBS_PATH } from '@/features/public/paths';
import { universityFilterOptions } from '@/features/public/university-filter';
import type { Locale } from '@/i18n/routing';
import { listClubsQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';

import { CLUB_CATEGORIES, CLUB_CLAIMED, type ClubFilters } from '../filters';

/**
 * Kulüp listesi süzgeci: üniversite, kategori, sahiplenme. Bölüm süzgeci yok: Go'da kulübün bölüm ilişkisi de, uçta
 * parametresi de yok (WEB-069 kaydı).
 */
export async function ClubFilterForm({
  filters,
  locale,
}: {
  filters: ClubFilters;
  locale: Locale;
}) {
  const [t, tClubs, tCategories, universities] = await Promise.all([
    getTranslations('public.filters'),
    getTranslations('clubs'),
    getTranslations('clubs.categories'),
    universityFilterOptions(locale),
  ]);
  return (
    <ListFilterForm
      path={CLUBS_PATH}
      searchLabel={t('searchClubs')}
      query={filters.q}
      queryMaxLength={listClubsQueryQMax}
      fields={[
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
          kind: 'select',
          name: CATEGORY_PARAM,
          label: tClubs('category'),
          value: filters.category,
          options: CLUB_CATEGORIES.map((value) => ({ value, label: tCategories(value) })),
        },
        {
          kind: 'select',
          name: CLAIMED_PARAM,
          label: t('claimed'),
          value: filters.claimed,
          options: CLUB_CLAIMED.map((value) => ({ value, label: t(`claimedValues.${value}`) })),
        },
      ]}
    />
  );
}
