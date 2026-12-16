import { getTranslations } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';

import { CompanyRow } from '@/features/companies/components/company-row';
import { loadCompanyCities, loadCompanyList } from '@/features/companies/data';
import { COMPANY_FILTER_PARAMS, readCompanyFilters } from '@/features/companies/filters';
import { rankCities } from '@/features/public/city-options';
import { DahaFazla } from '@/features/public/components/daha-fazla';
import { ListeFiltresi } from '@/features/public/components/liste-filtresi';
import {
  ListeBasligi,
  ListeBos,
  ListeHatasi,
  listeIzgaraSinifi,
} from '@/features/public/components/liste-sayfasi';
import {
  CITY_PARAM,
  listFilterQuery,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
} from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { loadPages, MORE_PARAM, readPageCount } from '@/features/public/more-pages';
import { COMPANIES_PATH } from '@/features/public/paths';
import { listCompaniesQueryQMax } from '@/lib/api/generated/zod/orgs/orgs.zod';

/** Liste sayfası boyu: 3 sütunlu ızgarada tam satırlar. */
const PAGE_SIZE = 24;

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, COMPANIES_PATH, 'companies', [
    ...Object.values(COMPANY_FILTER_PARAMS),
    MORE_PARAM,
  ]);

/**
 * Şirketler (koro-design S1 B30; WEB-112): başlık, arama + Şehir çip şeridi, `CompanyRow` satırları (3 sütun),
 * "Daha fazla göster". `listCompanies` (yalnız etkin şirketler, BE-184; `q` + `city`), ad sırası. Takip ve şirket
 * kaydı listede yok (prototip; takip şirket sayfasında, kayıt "Şirketler için" sayfasında).
 */
export default async function Page(props: ListPageProps) {
  const { cursor, search } = await readListPage(props);
  const filters = readCompanyFilters(search);
  const pages = readPageCount(search);
  const query = listFilterQuery(filters, COMPANY_FILTER_PARAMS);
  const [t, tFilters] = await Promise.all([
    getTranslations('companies'),
    getTranslations('public.filters'),
  ]);
  const [list, cityList] = await Promise.all([
    loadPages((c) => loadCompanyList(c, PAGE_SIZE, filters), { count: pages, cursor }).catch(
      (err: unknown) => {
        unstable_rethrow(err);
        return 'error' as const;
      },
    ),
    loadCompanyCities().catch((err: unknown) => {
      unstable_rethrow(err);
      return [];
    }),
  ]);
  if (list === null) notFound();
  const cities = rankCities(cityList, filters.city);
  return (
    <main id="main">
      <ListeBasligi>{t('listTitle')}</ListeBasligi>
      <ListeFiltresi
        path={COMPANIES_PATH}
        search={{
          name: SEARCH_PARAM,
          label: tFilters('searchCompanies'),
          value: filters.q,
          minLength: SEARCH_MIN_LENGTH,
          maxLength: listCompaniesQueryQMax,
        }}
        groups={
          cities.length > 0
            ? [
                {
                  name: CITY_PARAM,
                  label: tFilters('city'),
                  all: tFilters('allCities'),
                  value: filters.city,
                  options: cities,
                },
              ]
            : []
        }
      />
      {list === 'error' ? (
        <ListeHatasi path={COMPANIES_PATH} query={query} />
      ) : list.items.length === 0 ? (
        <ListeBos
          path={COMPANIES_PATH}
          filtered={Object.keys(query).length > 0}
          empty={t('empty')}
          noResults={t('noResults')}
        />
      ) : (
        <>
          <ul className={listeIzgaraSinifi(3)}>
            {list.items.map((company) => (
              <li key={company.slug} className="min-w-0">
                <CompanyRow company={company} />
              </li>
            ))}
          </ul>
          <DahaFazla
            path={COMPANIES_PATH}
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
