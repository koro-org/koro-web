import { getTranslations } from 'next-intl/server';

import { ListFilterForm } from '@/features/public/components/list-filter-form';
import { CITY_PARAM } from '@/features/public/list-filters';
import { COMPANIES_PATH } from '@/features/public/paths';
import {
  listCompaniesQueryCityMax,
  listCompaniesQueryQMax,
} from '@/lib/api/generated/zod/orgs/orgs.zod';

import type { CompanyFilters } from '../filters';

/** Şirket listesi süzgeci: ad araması ve şehir (Go'da şirket için kategori ya da üniversite ölçütü yok). */
export async function CompanyFilterForm({ filters }: { filters: CompanyFilters }) {
  const [t, tPublic] = await Promise.all([
    getTranslations('public.filters'),
    getTranslations('public'),
  ]);
  return (
    <ListFilterForm
      path={COMPANIES_PATH}
      searchLabel={t('searchCompanies')}
      query={filters.q}
      queryMaxLength={listCompaniesQueryQMax}
      fields={[
        {
          kind: 'text',
          name: CITY_PARAM,
          label: tPublic('city'),
          value: filters.city,
          maxLength: listCompaniesQueryCityMax,
        },
      ]}
    />
  );
}
