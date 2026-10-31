'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listOrgInvoices } from '@/lib/api/generated/endpoints/billing/billing';
import type { InvoiceList, ListOrgInvoicesParams } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

/**
 * Org'un faturaları (`listOrgInvoices`; WEB-012; 03 §5.18): düzenlediği (alacaklının hizmet faturaları) ve aldığı
 * (Koro'nun komisyon faturası) faturalar; planlı olanlar ticaret modelinin beklediği belgelerdir. Tutarlar Go'nun.
 */
export function InvoiceListView({
  orgId,
  kind,
  filter,
  first,
}: {
  orgId: string;
  kind: PanelKind;
  filter: Pick<ListOrgInvoicesParams, 'direction' | 'kind' | 'status'>;
  first: InvoiceList;
}) {
  const t = useTranslations('invoices');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgInvoices(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((inv) => (
          <CardListItem key={inv.invoice_id}>
            <article aria-labelledby={`invoice-${inv.invoice_id}`}>
              <h3 id={`invoice-${inv.invoice_id}`}>
                <Link href={orgPanelPaths(kind, orgId).invoice(inv.invoice_id)}>
                  {inv.invoice_no
                    ? t('rowTitleNo', { kind: t(`kinds.${inv.kind}`), no: inv.invoice_no })
                    : t('rowTitle', { kind: t(`kinds.${inv.kind}`) })}
                </Link>
              </h3>
              <DescriptionList>
                <dt>{t('fields.status')}</dt>
                <dd>
                  <Badge variant={statusBadgeVariant(inv.status)}>
                    {t(`statuses.${inv.status}`)}
                  </Badge>
                </dd>
                <dt>{t('fields.parties')}</dt>
                <dd>
                  {t('fields.partiesValue', {
                    issuer: inv.issuer_snapshot.title,
                    recipient: inv.recipient_snapshot.title,
                  })}
                </dd>
                <dt>{t('fields.total')}</dt>
                <dd>{formatMoney(inv.total_amount, inv.currency)}</dd>
                {inv.issue_date ? (
                  <>
                    <dt>{t('fields.issueDate')}</dt>
                    <dd>
                      <time dateTime={inv.issue_date}>
                        {format.dateTime(new Date(`${inv.issue_date}T12:00:00Z`), {
                          dateStyle: 'medium',
                        })}
                      </time>
                    </dd>
                  </>
                ) : null}
              </DescriptionList>
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
