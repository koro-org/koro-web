import { getTranslations } from 'next-intl/server';

import { FilterBar, type FilterOption } from '@/components/koro/filter-bar';
import {
  CATEGORY_PARAM,
  CLAIMED_PARAM,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import { CLUBS_PATH } from '@/features/public/paths';
import { listClubsQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';

import { CLUB_CATEGORIES, type ClubFilters } from '../filters';

/**
 * Kulüp listesi filtresi (07 §4.1 HL; WEB-100): arama · Üniversite ▾ · Kategori ▾ (satır içi, seçim hemen uygulanır) ·
 * "Doğrulanmış" çipi (yalnız olumlu taraf; 07 §6.3: "sahiplenilmemiş" herkese açık yüzde yazılmaz, eski
 * `sahiplenme=false` adresi okunur ama çip olarak sunulmaz). Bölüm filtresi yok: Go'da kulübün bölüm ilişkisi de,
 * uçta parametresi de yok (WEB-069 kaydı).
 */
export async function ClubFilterForm({
  filters,
  universities,
}: {
  filters: ClubFilters;
  /** Üniversite seçenekleri (katalog; okunamazsa boş, alan düşer). */
  universities: readonly FilterOption[];
}) {
  const [t, tClubs, tCategories] = await Promise.all([
    getTranslations('public.filters'),
    getTranslations('clubs'),
    getTranslations('clubs.categories'),
  ]);
  return (
    <FilterBar
      path={CLUBS_PATH}
      search={{
        name: SEARCH_PARAM,
        label: t('searchClubs'),
        value: filters.q,
        minLength: SEARCH_MIN_LENGTH,
        maxLength: listClubsQueryQMax,
      }}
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
      ]}
      chips={[
        {
          name: CLAIMED_PARAM,
          label: t('claimed'),
          value: filters.claimed,
          options: [{ value: 'true', label: t('claimedValues.true') }],
        },
      ]}
    />
  );
}
