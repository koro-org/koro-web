import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { FilterBar } from '@/components/koro/filter-bar';
import { UniversiteKutusu } from '@/components/koro/kulup-karti';
import { ListEmptyState } from '@/features/public/components/list-filter-form';
import { Pager } from '@/features/public/components/pager';
import { type ListPageProps, readListPage } from '@/features/public/list-page';
import { UNIVERSITIES_PATH } from '@/features/public/paths';
import { publicPageMetadata } from '@/features/public/seo';
import { loadUniversityList } from '@/features/universities/data';
import {
  readUniversitySearch,
  toUniversiteKutusu,
  UNIVERSITY_SEARCH_MAX,
  UNIVERSITY_SEARCH_MIN,
  UNIVERSITY_SEARCH_PARAM,
} from '@/features/universities/view';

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

/**
 * Üniversite dizini (07 §4.1 HL; WEB-070 → WEB-100): tek satır başlık, arama (ad, kısa ad, şehir; `listUniversities`
 * `q`), `UniversiteKutusu` ızgarası (kutunun tamamı bağlantı), "Sonraki sayfa". Ad sırası, cursor sayfalama.
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readListPage(props);
  const q = readUniversitySearch((await props.searchParams)[UNIVERSITY_SEARCH_PARAM]);
  const page = await loadUniversityList(cursor, q);
  if (!page) notFound();
  const t = await getTranslations('universities');
  return (
    <main id="main">
      <h1>{t('listTitle')}</h1>
      <FilterBar
        path={UNIVERSITIES_PATH}
        search={{
          name: UNIVERSITY_SEARCH_PARAM,
          label: t('searchQuery'),
          value: q,
          minLength: UNIVERSITY_SEARCH_MIN,
          maxLength: UNIVERSITY_SEARCH_MAX,
        }}
      />
      {page.items.length === 0 ? (
        <ListEmptyState path={UNIVERSITIES_PATH} filtered={Boolean(q)} />
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {page.items.map((university) => (
            <li key={university.universityId} className="flex min-w-0">
              <UniversiteKutusu
                className="w-full"
                headingLevel={2}
                university={toUniversiteKutusu(university)}
              />
            </li>
          ))}
        </ul>
      )}
      <Pager
        path={UNIVERSITIES_PATH}
        nextCursor={page.nextCursor}
        query={q ? { [UNIVERSITY_SEARCH_PARAM]: q } : {}}
      />
    </main>
  );
}
