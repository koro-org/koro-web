'use client';

import { ArrowRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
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
  const filtered = Boolean(params.status || params.kind || params.tax_id_review || params.q);
  const count = pages.items.length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b pb-2 text-sm">
        <p className="m-0 font-semibold tabular-nums" role="status">
          {count
            ? t(pages.hasMore ? 'shown' : 'results', { count })
            : t(filtered ? 'noMatches' : 'empty')}
        </p>
        {filtered ? (
          <Link className={baglantiClassName} href={ADMIN_PATHS.orgs}>
            {t('clear')}
          </Link>
        ) : null}
      </div>
      {count ? (
        <CardList className="mb-0">
          {pages.items.map((o) => (
            <CardListItem key={o.org_id}>
              <Link
                href={ADMIN_PATHS.org(o.org_id)}
                aria-labelledby={`org-name-${o.org_id}`}
                aria-describedby={
                  o.status === 'pending_review' ? `org-review-${o.org_id}` : undefined
                }
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 font-semibold lg:min-h-8"
              >
                <span
                  id={`org-name-${o.org_id}`}
                  className="break-words text-foreground"
                  dir="auto"
                >
                  {o.name}
                </span>
                {o.status === 'pending_review' ? (
                  <span
                    id={`org-review-${o.org_id}`}
                    className="inline-flex items-center gap-2 text-sm"
                  >
                    {t('review')} <ArrowRightIcon aria-hidden="true" className="size-4" />
                  </span>
                ) : null}
              </Link>
              <p className="m-0 text-sm text-muted-foreground">
                {label('admin.orgKinds', o.kind)}
                {o.city ? ` · ${o.city}` : null}
                {' · '}
                {t('createdAt', {
                  date: format.dateTime(new Date(o.created_at), { dateStyle: 'medium' }),
                })}
                {' · '}
                {label('admin.orgStatuses', o.status)}
                {o.verified ? ` · ${t('verified')}` : null}
              </p>
              {o.company?.tax_id_review_requested_at ? (
                <p className="m-0 text-sm">
                  {t('taxIdReviewWaiting', {
                    date: format.dateTime(new Date(o.company.tax_id_review_requested_at), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                  })}
                </p>
              ) : null}
              {o.company ? (
                <CompanyReviewBadges
                  taxIdValid={o.company.tax_id_valid}
                  domainVerified={o.company.domain_verified}
                />
              ) : null}
            </CardListItem>
          ))}
        </CardList>
      ) : null}
      <LoadMore pages={pages} />
    </div>
  );
}
