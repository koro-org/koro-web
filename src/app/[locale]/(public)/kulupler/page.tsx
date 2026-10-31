import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { CardList } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ClubCard } from '@/features/clubs/components/club-card';
import { loadClubList } from '@/features/clubs/data';
import { OrgActions } from '@/features/follows/components/org-actions';
import { Pager } from '@/features/public/components/pager';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, CLUBS_PATH, 'clubs');

/**
 * Kulüp listesi (ad sırası, cursor sayfalama). Kartta takip düğmesi (okur durumu önbellek dışı); katılma kulüp
 * sayfasında. Arama/filtre tasarımla gelir.
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readListPage(props);
  const page = await loadClubList(cursor);
  if (!page) notFound();
  const t = await getTranslations();
  // Okurun takip durumu sayfa başına tek toplu çağrıyla (önbellek dışı delikler aynı listeyi verir).
  const orgIds = page.items.map((item) => item.orgId);
  return (
    <main id="main">
      <h1>{t('clubs.listTitle')}</h1>
      {page.items.length === 0 ? <EmptyState title={t('public.empty')} /> : null}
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
      <Pager path={CLUBS_PATH} nextCursor={page.nextCursor} />
    </main>
  );
}
