import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { CardList } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Pager } from '@/features/public/components/pager';
import { type ListPageProps, readListPage } from '@/features/public/list-page';
import { UNIVERSITIES_PATH } from '@/features/public/paths';
import { publicPageMetadata } from '@/features/public/seo';
import { UniversityCard } from '@/features/universities/components/university-card';
import { UniversitySearch } from '@/features/universities/components/university-search';
import { loadUniversityList } from '@/features/universities/data';
import { readUniversitySearch, UNIVERSITY_SEARCH_PARAM } from '@/features/universities/view';

/** İmleçli ve aramalı sayfalar dizine girmez (kanonik = ilk sayfa), bağlantıları izlenir. */
export async function generateMetadata(props: ListPageProps): Promise<Metadata> {
  const { locale, cursor } = await readListPage(props);
  const q = readUniversitySearch((await props.searchParams)[UNIVERSITY_SEARCH_PARAM]);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: UNIVERSITIES_PATH,
    locale,
    title: t('universities.listTitle'),
    description: t('universities.listDescription'),
    siteName: t('common.appName'),
    indexable: !cursor && !q,
  });
}

/** Üniversite dizini (WEB-070): ad sırası, cursor sayfalama, ad/kısa ad/şehir araması (`listUniversities`). */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readListPage(props);
  const q = readUniversitySearch((await props.searchParams)[UNIVERSITY_SEARCH_PARAM]);
  const page = await loadUniversityList(cursor, q);
  if (!page) notFound();
  const [t, tPublic] = await Promise.all([
    getTranslations('universities'),
    getTranslations('public'),
  ]);
  return (
    <main id="main">
      <h1>{t('listTitle')}</h1>
      <p>{t('listDescription')}</p>
      <UniversitySearch q={q} />
      {page.items.length === 0 ? (
        <EmptyState title={q ? t('noResults') : tPublic('empty')} />
      ) : (
        <CardList columns={3}>
          {page.items.map((university) => (
            <UniversityCard key={university.universityId} university={university} />
          ))}
        </CardList>
      )}
      <Pager
        path={UNIVERSITIES_PATH}
        nextCursor={page.nextCursor}
        query={q ? { [UNIVERSITY_SEARCH_PARAM]: q } : {}}
      />
    </main>
  );
}
