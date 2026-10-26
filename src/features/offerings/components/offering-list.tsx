'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listOrgOfferings } from '@/lib/api/generated/endpoints/catalog/catalog';
import type {
  ListOrgOfferingsStatus,
  OfferingDTO,
  OfferingListOutputBody,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { formatMoney, formatRateBp } from '@/lib/money';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

/**
 * Org'un teklifleri (`listOrgOfferings`, taslaklar dahil, en yeni önce; WEB-012). İlk sayfa sunucuda, devamı istemcide
 * (imleç URL'ye girmez). Fiyat Go'nun kuruş alanı (KDV hariç) ve hizmetin KDV oranı; hesap yok.
 */
export function OfferingListView({
  orgId,
  kind,
  status,
  first,
}: {
  orgId: string;
  kind: PanelKind;
  status?: ListOrgOfferingsStatus;
  first: OfferingListOutputBody;
}) {
  const t = useTranslations('offerings');
  const pages = useCursorPages(first, (cursor) =>
    listOrgOfferings(orgId, { limit: ORG_PAGE_SIZE, cursor, ...(status ? { status } : {}) }),
  );
  if (pages.items.length === 0) return <p>{t('list.empty')}</p>;
  return (
    <>
      <ul>
        {pages.items.map((offering) => (
          <li key={offering.offering_id}>
            <OfferingRow
              offering={offering}
              href={orgPanelPaths(kind, orgId).offering(offering.offering_id)}
            />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}

function OfferingRow({ offering, href }: { offering: OfferingDTO; href: string }) {
  const t = useTranslations('offerings');
  const titleId = `offering-${offering.offering_id}`;
  const approval = offering.approval;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>
        <Link href={href}>{offering.title}</Link>
      </h3>
      <dl>
        <dt>{t('fields.status')}</dt>
        <dd>{t(`statuses.${offering.status}`)}</dd>
        <dt>{t('fields.service')}</dt>
        <dd>{offering.service.name}</dd>
        <dt>{t('fields.unitPrice')}</dt>
        <dd>
          {t('fields.priceExclVat', {
            price: formatMoney(offering.unit_price_amount, offering.currency),
            vat: formatRateBp(offering.vat_rate_bp),
          })}
        </dd>
        <dt>{t('fields.remaining')}</dt>
        <dd>
          {offering.quantity_remaining === null
            ? t('fields.unlimited')
            : t('fields.units', { count: offering.quantity_remaining })}
        </dd>
        {approval ? (
          <>
            <dt>{t('fields.sold')}</dt>
            <dd>{t('fields.units', { count: approval.quantity_sold })}</dd>
          </>
        ) : null}
        {offering.event ? (
          <>
            <dt>{t('fields.event')}</dt>
            <dd>{offering.event.title}</dd>
          </>
        ) : null}
        {approval?.requires_university_approval ? (
          <>
            <dt>{t('fields.universityApproval')}</dt>
            <dd>{t(`universityStatuses.${approval.university_approval_status}`)}</dd>
          </>
        ) : null}
      </dl>
    </article>
  );
}
