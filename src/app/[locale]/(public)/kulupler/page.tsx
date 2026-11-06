import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { CardList } from '@/components/ui/card-list';
import { ClubCard } from '@/features/clubs/components/club-card';
import { ClubFilterForm } from '@/features/clubs/components/club-filter-form';
import { loadClubList } from '@/features/clubs/data';
import { CLUB_FILTER_PARAMS, readClubFilters } from '@/features/clubs/filters';
import { OrgActions } from '@/features/follows/components/org-actions';
import { ListEmptyState } from '@/features/public/components/list-filter-form';
import { Pager } from '@/features/public/components/pager';
import { listFilterQuery } from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, CLUBS_PATH, 'clubs', Object.values(CLUB_FILTER_PARAMS));

/**
 * Kulüp listesi (ad sırası, cursor sayfalama). Kartta takip düğmesi (okur durumu önbellek dışı); katılma kulüp
 * sayfasında. Arama ve süzgeç adreste (WEB-069).
 */
export default async function Page(props: ListPageProps) {
  const { locale, cursor, search } = await readListPage(props);
  const filters = readClubFilters(search);
  const query = listFilterQuery(filters, CLUB_FILTER_PARAMS);
  const page = await loadClubList(cursor, undefined, filters);
  if (!page) notFound();
  const t = await getTranslations();
  // Okurun takip durumu sayfa başına tek toplu çağrıyla (önbellek dışı delikler aynı listeyi verir).
  const orgIds = page.items.map((item) => item.orgId);
  return (
    <main id="main">
      <h1>{t('clubs.listTitle')}</h1>
      <ClubFilterForm filters={filters} locale={locale} />
      {page.items.length === 0 ? (
        <ListEmptyState path={CLUBS_PATH} filtered={Object.keys(query).length > 0} />
      ) : null}
      <CardList columns={3}>
        {page.items.map((c) => (
          <ClubCard key={c.slug} club={c}>
            <OrgActions
              orgId={c.orgId}
              joinable={false}
              returnPath={CLUBS_PATH}
              pageOrgIds={orgIds}
            />
          </ClubCard>
        ))}
      </CardList>
      <Pager path={CLUBS_PATH} nextCursor={page.nextCursor} query={query} />
    </main>
  );
}
