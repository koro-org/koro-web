import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { loadCompanyList } from '@/features/companies/data';
import { OrgActions } from '@/features/follows/components/org-actions';
import { Pager } from '@/features/public/components/pager';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { companyPath, COMPANIES_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { COMPANY_CREATE_PATH } from '@/lib/routes';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, COMPANIES_PATH, 'companies');

/**
 * Şirket listesi (`listCompanies`, ad sırası; BE-120). Kartta takip düğmesi (okur durumu önbellek dışı). Şirket kaydı
 * bağlantısı (WEB-036) okurdan bağımsızdır; oturumsuz okuru proxy girişe gönderir.
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readListPage(props);
  const page = await loadCompanyList(cursor);
  if (!page) notFound();
  const t = await getTranslations();
  // Okurun takip durumu sayfa başına tek toplu çağrıyla (önbellek dışı delikler aynı listeyi verir).
  const orgIds = page.items.map((item) => item.orgId);
  return (
    <main id="main">
      <h1>{t('companies.listTitle')}</h1>
      {page.items.length === 0 ? <EmptyState title={t('public.empty')} /> : null}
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
      <Pager path={COMPANIES_PATH} nextCursor={page.nextCursor} />
      <p className="mt-6">
        <Link href={COMPANY_CREATE_PATH} className={buttonVariants({ variant: 'outline' })}>
          {t('companies.registerCta')}
        </Link>
      </p>
    </main>
  );
}
