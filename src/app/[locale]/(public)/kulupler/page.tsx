import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ClubFilterForm } from '@/features/clubs/components/club-filter-form';
import { ClubGrid } from '@/features/clubs/components/club-grid';
import { loadClubList } from '@/features/clubs/data';
import { CLUB_FILTER_PARAMS, readClubFilters } from '@/features/clubs/filters';
import { ListEmptyState } from '@/features/public/components/list-filter-form';
import { Pager } from '@/features/public/components/pager';
import { listFilterQuery } from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';
import { universityFilterOptions } from '@/features/public/university-filter';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, CLUBS_PATH, 'clubs', Object.values(CLUB_FILTER_PARAMS));

/**
 * Kulüp listesi (07 §4.1 HL; WEB-100): tek satır başlık, filtre çubuğu, `KulupKarti` ızgarası (tek eylem "Takip et";
 * okur durumu önbellek dışı), "Sonraki sayfa". Ad sırası, cursor sayfalama; arama ve filtre adreste (WEB-069).
 */
export default async function Page(props: ListPageProps) {
  const { locale, cursor, search } = await readListPage(props);
  const filters = readClubFilters(search);
  const query = listFilterQuery(filters, CLUB_FILTER_PARAMS);
  const [page, universities] = await Promise.all([
    loadClubList(cursor, undefined, filters),
    universityFilterOptions(locale),
  ]);
  if (!page) notFound();
  const t = await getTranslations('clubs');
  return (
    <main id="main">
      <h1>{t('listTitle')}</h1>
      <ClubFilterForm filters={filters} universities={universities} />
      {page.items.length === 0 ? (
        <ListEmptyState path={CLUBS_PATH} filtered={Object.keys(query).length > 0} />
      ) : (
        <ClubGrid
          clubs={page.items}
          universityNames={new Map(universities.map((u) => [u.value, u.label]))}
          followReturnPath={CLUBS_PATH}
        />
      )}
      <Pager path={CLUBS_PATH} nextCursor={page.nextCursor} query={query} />
    </main>
  );
}
