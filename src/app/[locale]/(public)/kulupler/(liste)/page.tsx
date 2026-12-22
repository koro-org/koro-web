import { getTranslations } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';

import { wholePage } from '@/components/shell/whole-page';
import { ClubListCard } from '@/features/clubs/components/club-list-card';
import { loadClubList } from '@/features/clubs/data';
import { CLUB_FILTER_PARAMS, readClubFilters } from '@/features/clubs/filters';
import { AramaKapsami } from '@/features/public/components/arama-kapsami';
import { DahaFazla } from '@/features/public/components/daha-fazla';
import { ListeFiltresi } from '@/features/public/components/liste-filtresi';
import {
  ListeBasligi,
  ListeBos,
  ListeHatasi,
  listeIzgaraSinifi,
} from '@/features/public/components/liste-sayfasi';
import { labelOr } from '@/features/public/labels';
import {
  CATEGORY_PARAM,
  compactFilters,
  listFilterQuery,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { knownTotal, loadPages, MORE_PARAM, readPageCount } from '@/features/public/more-pages';
import { CLUBS_PATH } from '@/features/public/paths';
import { loadUniversityDirectory } from '@/features/universities/data';
import { listClubsQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';

/** Liste sayfası boyu: 4 sütunlu ızgarada tam satırlar (prototip: "ilk 24 kulüp"). */
const PAGE_SIZE = 24;

/**
 * Kategori seçenekleri (koro-design v1.2 F1): dokuz kategori + "Diğer"; hassas kategoriler (din, siyaset, kimlik)
 * seçenek değildir, adresteki değer yine okunur (`readClubFilters`).
 */
const LIST_CATEGORIES = [
  'academic',
  'technology',
  'career',
  'entrepreneurship',
  'arts',
  'culture',
  'sports',
  'social_responsibility',
  'hobby',
  'other',
] as const;

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, CLUBS_PATH, 'clubs', [...Object.values(CLUB_FILTER_PARAMS), MORE_PARAM]);

/**
 * Kulüpler (koro-design S1 B6; WEB-112, v1.2 F1 WEB-172): başlık, tek satır süzgeç (arama + Üniversite ve Kategori
 * seçicileri + sonuç sayısı), `ClubListCard` ızgarası, "Daha fazla göster" (sonraki sayfa altına eklenir). Ad sırası,
 * imleçli okuma; süzgeç ve sayfa sayısı adreste. Sahiplenme süzgeci herkese açık yüzde yok (prototip). Liste Go
 * hatasında yerinde "Yüklenemedi." + Tekrar dene; üniversite dizini okunamazsa yalnız üniversite seçicisi düşer.
 * Sonuç sayısı yalnız liste baştan sona okunduysa yazılır (`knownTotal`): yanıtta toplam yok.
 */
async function Page(props: ListPageProps) {
  const { cursor, search } = await readListPage(props);
  // Sahiplenme süzgeci herkese açık yüzde yok (prototip); eski `?sahiplenme=` adresi süzgeçsiz açılır.
  const { q, university_id, category } = readClubFilters(search);
  const filters = compactFilters({ q, university_id, category });
  const pages = readPageCount(search);
  const query = listFilterQuery(filters, CLUB_FILTER_PARAMS);
  const [t, tFilters, tCategories] = await Promise.all([
    getTranslations('clubs'),
    getTranslations('public.filters'),
    getTranslations('clubs.categories'),
  ]);
  const [list, universities] = await Promise.all([
    loadPages((c) => loadClubList(c, PAGE_SIZE, filters), { count: pages, cursor }).catch(
      (err: unknown) => {
        unstable_rethrow(err);
        return 'error' as const;
      },
    ),
    loadUniversityDirectory().catch((err: unknown) => {
      unstable_rethrow(err);
      return [];
    }),
  ]);
  if (list === null) notFound();
  const universityLabel = new Map(universities.map((u) => [u.universityId, u.shortName ?? u.name]));
  const total = knownTotal(list, cursor);
  return (
    <main id="main">
      <ListeBasligi>{t('listTitle')}</ListeBasligi>
      <AramaKapsami current="clubs" query={filters.q} universityId={filters.university_id} />
      <ListeFiltresi
        duzen="satir"
        sonuc={total === undefined ? undefined : t('resultCount', { count: total })}
        path={CLUBS_PATH}
        search={{
          name: SEARCH_PARAM,
          label: tFilters('searchClubs'),
          value: filters.q,
          minLength: SEARCH_MIN_LENGTH,
          maxLength: listClubsQueryQMax,
        }}
        groups={[
          ...(universities.length > 0
            ? [
                {
                  name: UNIVERSITY_PARAM,
                  label: tFilters('university'),
                  all: tFilters('allUniversities'),
                  value: filters.university_id,
                  options: [...universityLabel].map(([value, label]) => ({ value, label })),
                },
              ]
            : []),
          {
            name: CATEGORY_PARAM,
            label: t('category'),
            all: t('allCategories'),
            value: filters.category,
            options: LIST_CATEGORIES.map((value) => ({ value, label: tCategories(value) })),
          },
        ]}
      />
      {list === 'error' ? (
        <ListeHatasi path={CLUBS_PATH} query={query} />
      ) : list.items.length === 0 ? (
        <ListeBos
          path={CLUBS_PATH}
          filtered={Object.keys(query).length > 0}
          empty={t('empty')}
          noResults={t('noResults')}
        />
      ) : (
        <>
          <ul className={listeIzgaraSinifi(4)}>
            {list.items.map((club) => (
              <li key={club.orgId} className="min-w-0">
                <ClubListCard
                  club={club}
                  category={labelOr(tCategories, club.category)}
                  university={universityLabel.get(club.universityId)}
                />
              </li>
            ))}
          </ul>
          <DahaFazla
            path={CLUBS_PATH}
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
