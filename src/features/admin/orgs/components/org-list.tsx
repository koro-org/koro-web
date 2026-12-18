'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { CompanyReviewBadges } from '@/features/company/components/company-review-badges';
import { Link } from '@/i18n/navigation';
import { adminListOrgs } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { AdminListOrgsParams, AdminOrgDTO, AdminOrgList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Organizasyonlar (`adminListOrgs`; 03 §5.2 `orgs.org.list_admin`: moderatör, destek, pad). Süzgeçler (tür, durum, ad,
 * vergi kimliği incelemesi) kişisel veri değildir ve sayfanın adresindedir; devam sayfaları istemcide aynı süzgeçle.
 * Şirket satırında başvurunun inceleme bayrakları (`company`: vergi kimliği, alan adı; BE-165) rozet olarak: onay öncesi
 * uyarı. Yeni vergi kimliği karar bekliyorsa ne zamandan beri (`tax_id_review_requested_at`, BE-206; WEB-091).
 */
export function OrgList({ params, first }: { params: AdminListOrgsParams; first: AdminOrgList }) {
  const t = useTranslations('admin.orgs');
  const label = useEnumLabel();
  const format = useFormatter();
  const pages = useCursorPages<AdminOrgDTO>(first, (cursor) =>
    adminListOrgs({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((o) => (
          <CardListItem key={o.org_id}>
            <p>
              <Link href={ADMIN_PATHS.org(o.org_id)}>{o.name}</Link>
              {' · '}
              {label('admin.orgKinds', o.kind)}
              {' · '}
              {label('admin.orgStatuses', o.status)}
              {o.verified ? ` · ${t('verified')}` : null}
              {o.city ? ` · ${o.city}` : null}
              {' · '}
              {t('createdAt', {
                date: format.dateTime(new Date(o.created_at), { dateStyle: 'medium' }),
              })}
              {o.company?.tax_id_review_requested_at
                ? ` · ${t('taxIdReviewWaiting', {
                    date: format.dateTime(new Date(o.company.tax_id_review_requested_at), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                  })}`
                : null}
              {o.company ? (
                <>
                  {' '}
                  <CompanyReviewBadges
                    taxIdValid={o.company.tax_id_valid}
                    domainVerified={o.company.domain_verified}
                  />
                </>
              ) : null}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
