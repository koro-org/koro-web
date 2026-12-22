import { getTranslations } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';

import { wholePage } from '@/components/shell/whole-page';
import { CompanyRow } from '@/features/companies/components/company-row';
import { SectorFilter } from '@/features/companies/components/sector-filter';
import { loadCompanyCities, loadCompanyList, loadCompanySectors } from '@/features/companies/data';
import { COMPANY_FILTER_PARAMS, readCompanyFilters } from '@/features/companies/filters';
import { sectorName } from '@/features/companies/sectors';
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
  SECTOR_PARAM,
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
 * Şirketler (koro-design S1 B30; WEB-112): başlık, arama, aramalı sektör seçici (WEB-129), Şehir çip şeridi,
 * `CompanyRow` satırları (3 sütun), "Daha fazla göster". `listCompanies` (yalnız etkin şirketler, BE-184; `q`, `city`,
 * `sector_code`), ad sırası. Takip ve şirket kaydı listede yok (prototip; takip şirket sayfasında, kayıt "Şirketler
 * için" sayfasında).
 */
async function Page(props: ListPageProps) {
  const { locale, cursor, search } = await readListPage(props);
  // Katalog süzgeçten önce: bilinmeyen sektör Go'ya gitmez. Okunamazsa sektör süzgeci ve adları düşer, liste açılır.
  const sectors = await loadCompanySectors(locale).catch((err: unknown) => {
    unstable_rethrow(err);
    return [];
  });
  const filters = readCompanyFilters(
    search,
    sectors.map((s) => s.value),
  );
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
        selector={
          sectors.length > 0 ? (
            <SectorFilter
              path={COMPANIES_PATH}
              query={query}
              name={SECTOR_PARAM}
              label={tFilters('sector')}
              all={tFilters('allSectors')}
              value={filters.sector_code}
              options={sectors}
            />
          ) : undefined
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
          <ul className={listeIzgaraSinifi(3, true)}>
            {list.items.map((company) => (
              <li key={company.slug} className="min-w-0">
                <CompanyRow company={company} sector={sectorName(sectors, company.sectorCode)} />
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

export default wholePage(Page);
