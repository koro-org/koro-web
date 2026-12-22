import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';

import { compactQuery } from '@/components/koro/filter-query';
import { wholePage } from '@/components/shell/whole-page';
import { DahaFazla } from '@/features/public/components/daha-fazla';
import { ListeFiltresi } from '@/features/public/components/liste-filtresi';
import {
  ListeBasligi,
  ListeBos,
  ListeHatasi,
  listeIzgaraSinifi,
} from '@/features/public/components/liste-sayfasi';
import { rankCities } from '@/features/public/city-options';
import { CITY_PARAM, hasFilterParam } from '@/features/public/list-filters';
import { type ListPageProps, readListPage } from '@/features/public/list-page';
import { knownTotal, loadPages, MORE_PARAM, readPageCount } from '@/features/public/more-pages';
import { UNIVERSITIES_PATH } from '@/features/public/paths';
import { publicPageMetadata } from '@/features/public/seo';
import { UniversiteKarti } from '@/features/universities/components/universite-karti';
import { loadUniversityDirectory, loadUniversityList } from '@/features/universities/data';
import {
  readUniversityFilters,
  toListFilters,
  UNIVERSITY_FILTER_PARAMS,
  UNIVERSITY_TYPE_PARAM,
  UNIVERSITY_TYPES,
} from '@/features/universities/filters';
import {
  readUniversitySearch,
  UNIVERSITY_SEARCH_MAX,
  UNIVERSITY_SEARCH_MIN,
  UNIVERSITY_SEARCH_PARAM,
} from '@/features/universities/view';

/** Liste sayfası boyu: 3 sütunlu ızgarada tam satırlar. */
const PAGE_SIZE = 24;

/** İmleçli, aramalı ve süzgeçli sayfalar dizine girmez (kanonik = ilk sayfa), bağlantıları izlenir. */
export async function generateMetadata(props: ListPageProps): Promise<Metadata> {
  const { locale, cursor, search } = await readListPage(props);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: UNIVERSITIES_PATH,
    locale,
    title: t('universities.listTitle'),
    description: t('universities.listDescription'),
    siteName: t('common.appName'),
    indexable:
      !cursor &&
      !hasFilterParam(search, [UNIVERSITY_SEARCH_PARAM, ...UNIVERSITY_FILTER_PARAMS, MORE_PARAM]),
  });
}

/**
 * Üniversiteler (koro-design S1 B8; WEB-112, v1.2 F1 WEB-172): başlık, tek satır süzgeç (arama: ad, kısa ad, şehir +
 * Şehir ve Tür seçicileri + sonuç sayısı), `UniversiteKarti` ızgarası (kapak bandı + kısa ad), "Daha fazla göster".
 * Ad sırası, imleçli okuma; süzgeçler Go'nun `city`/`type`'ı. Şehirler dizinden (en çok üniversitesi olan önce); dizin
 * okunamazsa yalnız şehir seçicisi düşer. Sonuç sayısı yalnız liste baştan sona okunduysa yazılır (yanıtta toplam yok).
 */
async function Page(props: ListPageProps) {
  const { cursor, search } = await readListPage(props);
  const q = readUniversitySearch(search[UNIVERSITY_SEARCH_PARAM]);
  const state = readUniversityFilters(search);
  const pages = readPageCount(search);
  const query = compactQuery({
    [UNIVERSITY_SEARCH_PARAM]: q,
    [CITY_PARAM]: state.city,
    [UNIVERSITY_TYPE_PARAM]: state.type,
  });
  const [t, tFilters] = await Promise.all([
    getTranslations('universities'),
    getTranslations('public.filters'),
  ]);
  const [list, directory] = await Promise.all([
    loadPages((c) => loadUniversityList(c, q, PAGE_SIZE, toListFilters(state)), {
      count: pages,
      cursor,
    }).catch((err: unknown) => {
      unstable_rethrow(err);
      return 'error' as const;
    }),
    loadUniversityDirectory().catch((err: unknown) => {
      unstable_rethrow(err);
      return [];
    }),
  ]);
  if (list === null) notFound();
  const total = knownTotal(list, cursor);
  const cities = rankCities(
    directory.map((u) => u.city),
    state.city,
  );
  return (
    <main id="main">
      <ListeBasligi>{t('listTitle')}</ListeBasligi>
      <ListeFiltresi
        duzen="satir"
        sonuc={total === undefined ? undefined : t('resultCount', { count: total })}
        path={UNIVERSITIES_PATH}
        search={{
          name: UNIVERSITY_SEARCH_PARAM,
          label: t('search'),
          value: q,
          minLength: UNIVERSITY_SEARCH_MIN,
          maxLength: UNIVERSITY_SEARCH_MAX,
        }}
        groups={[
          ...(cities.length > 0
            ? [
                {
                  name: CITY_PARAM,
                  label: tFilters('city'),
                  all: tFilters('allCities'),
                  value: state.city,
                  options: cities,
                },
              ]
            : []),
          {
            name: UNIVERSITY_TYPE_PARAM,
            label: t('type'),
            all: t('types.all'),
            value: state.type,
            options: (Object.keys(UNIVERSITY_TYPES) as (keyof typeof UNIVERSITY_TYPES)[]).map(
              (value) => ({ value, label: t(`types.${value}`) }),
            ),
          },
        ]}
      />
      {list === 'error' ? (
        <ListeHatasi path={UNIVERSITIES_PATH} query={query} />
      ) : list.items.length === 0 ? (
        <ListeBos
          path={UNIVERSITIES_PATH}
          filtered={Object.keys(query).length > 0}
          empty={t('empty')}
          noResults={t('noResults')}
        />
      ) : (
        <>
          <ul className={listeIzgaraSinifi(3)}>
            {list.items.map((university) => (
              <li key={university.universityId} className="min-w-0">
                <UniversiteKarti university={university} />
              </li>
            ))}
          </ul>
          <DahaFazla
            path={UNIVERSITIES_PATH}
            query={query}
            pages={pages}
            nextCursor={list.nextCursor}
            cursorMode={Boolean(cursor)}
          />
        </>
      )}
    </main>
  );
}

export default wholePage(Page);
