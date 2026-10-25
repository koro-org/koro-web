import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { loadClubList } from '@/features/clubs/data';
import { Pager } from '@/features/public/components/pager';
import { labelOr } from '@/features/public/labels';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { clubPath, CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, CLUBS_PATH, 'clubs');

/** Kulüp listesi (ad sırası, cursor sayfalama). Arama/filtre tasarımla gelir. */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readListPage(props);
  const page = await loadClubList(cursor);
  if (!page) notFound();
  const t = await getTranslations();
  const categories = await getTranslations('clubs.categories');
  return (
    <main id="main">
      <h1>{t('clubs.listTitle')}</h1>
      {page.items.length === 0 ? <p>{t('public.empty')}</p> : null}
      <ul>
        {page.items.map((c) => (
          <li key={c.slug}>
            <Link href={clubPath(c.slug)}>{c.name}</Link> · {labelOr(categories, c.category)}
            {c.memberCount !== null ? <> · {t('clubs.members', { count: c.memberCount })}</> : null}
          </li>
        ))}
      </ul>
      <Pager path={CLUBS_PATH} nextCursor={page.nextCursor} />
    </main>
  );
}
