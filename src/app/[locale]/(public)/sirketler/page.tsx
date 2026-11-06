import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { CompanyFilterForm } from '@/features/companies/components/company-filter-form';
import { loadCompanyList } from '@/features/companies/data';
import { COMPANY_FILTER_PARAMS, readCompanyFilters } from '@/features/companies/filters';
import { OrgActions } from '@/features/follows/components/org-actions';
import { ListEmptyState } from '@/features/public/components/list-filter-form';
import { Pager } from '@/features/public/components/pager';
import { listFilterQuery } from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { companyPath, COMPANIES_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { COMPANY_CREATE_PATH } from '@/lib/routes';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, COMPANIES_PATH, 'companies', Object.values(COMPANY_FILTER_PARAMS));

/**
 * Şirket listesi (`listCompanies`, ad sırası; BE-120; arama ve şehir süzgeci WEB-069). Kartta takip düğmesi (okur durumu önbellek dışı). Şirket kaydı
 * bağlantısı (WEB-036) okurdan bağımsızdır; oturumsuz okuru proxy girişe gönderir.
 */
export default async function Page(props: ListPageProps) {
  const { cursor, search } = await readListPage(props);
  const filters = readCompanyFilters(search);
  const query = listFilterQuery(filters, COMPANY_FILTER_PARAMS);
  const page = await loadCompanyList(cursor, undefined, filters);
  if (!page) notFound();
  const t = await getTranslations();
  // Okurun takip durumu sayfa başına tek toplu çağrıyla (önbellek dışı delikler aynı listeyi verir).
  const orgIds = page.items.map((item) => item.orgId);
  return (
    <main id="main">
      <h1>{t('companies.listTitle')}</h1>
      <CompanyFilterForm filters={filters} />
      {page.items.length === 0 ? (
        <ListEmptyState path={COMPANIES_PATH} filtered={Object.keys(query).length > 0} />
      ) : null}
      <CardList columns={3}>
        {page.items.map((c) => (
          <CardListItem key={c.slug}>
            <div className="flex min-w-0 flex-col gap-1">
              <Link
                href={companyPath(c.slug)}
                className="font-semibold text-primary hover:underline"
              >
                {c.name}
              </Link>
              {c.city ? <span className="text-sm text-muted-foreground">{c.city}</span> : null}
              {c.verified ? <Badge variant="success">{t('public.verified')}</Badge> : null}
            </div>
            <OrgActions
              orgId={c.orgId}
              joinable={false}
              returnPath={COMPANIES_PATH}
              pageOrgIds={orgIds}
            />
          </CardListItem>
        ))}
      </CardList>
      <Pager path={COMPANIES_PATH} nextCursor={page.nextCursor} query={query} />
      <p className="mt-6">
        <Link href={COMPANY_CREATE_PATH} className={buttonVariants({ variant: 'outline' })}>
          {t('companies.registerCta')}
        </Link>
      </p>
    </main>
  );
}
