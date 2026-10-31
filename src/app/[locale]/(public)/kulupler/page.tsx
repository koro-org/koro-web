import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { loadClubList } from '@/features/clubs/data';
import { OrgActions } from '@/features/follows/components/org-actions';
import { Pager } from '@/features/public/components/pager';
import { PublicImage } from '@/features/public/components/public-image';
import { labelOr } from '@/features/public/labels';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { clubPath, CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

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
  const categories = await getTranslations('clubs.categories');
  return (
    <main id="main">
      <h1>{t('clubs.listTitle')}</h1>
      {page.items.length === 0 ? <EmptyState title={t('public.empty')} /> : null}
      <CardList columns={3}>
        {page.items.map((c) => (
          <CardListItem key={c.slug}>
            <div className="flex items-start gap-3">
              {/* Logo adın yanında süstür (ad bağlantıda): boş alt metin. */}
              {c.logoUrl ? (
                <PublicImage
                  src={c.logoUrl}
                  alt=""
                  className="size-12 shrink-0 rounded-md border object-cover"
                />
              ) : null}
              <div className="flex min-w-0 flex-col">
                <Link
                  href={clubPath(c.slug)}
                  className="font-semibold text-primary hover:underline"
                >
                  {c.name}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {labelOr(categories, c.category)}
                  {c.memberCount !== null ? (
                    <> · {t('clubs.members', { count: c.memberCount })}</>
                  ) : null}
                </span>
              </div>
            </div>
            <OrgActions
              orgId={c.orgId}
              joinable={false}
              returnPath={CLUBS_PATH}
              pageOrgIds={orgIds}
            />
          </CardListItem>
        ))}
      </CardList>
      <Pager path={CLUBS_PATH} nextCursor={page.nextCursor} />
    </main>
  );
}
