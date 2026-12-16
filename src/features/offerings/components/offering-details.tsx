import { useFormatter, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem, cardSubheadingClassName } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import type { OfferingDTO } from '@/lib/api/generated/model';
import { formatMoney, formatRateBp } from '@/lib/money';

/**
 * Teklifin ayrıntısı (`getOffering`, satıcı görünümü; WEB-012): durum, onay bloğu (platform ve gerekiyorsa üniversite
 * onayı, ret/iptal gerekçesi), fiyat ve KDV oranı, stok, paket içeriği. Bütün tutarlar Go'nun alanı; `buyer_fee_amount`
 * komisyon alıcıdan alınıyorsa Go'nun birim başına tahminidir. Sunucuda da istemcide de çizilir (hook yok, async yok).
 */
export function OfferingDetails({
  offering,
  titleId,
}: {
  offering: OfferingDTO;
  /**
   * Teklif başlığının kimliği, liste kartında (WEB-059): alt bölümler "<bölüm> <teklif>" adını alır; aynı sayfadaki
   * birden çok teklifin bölüm landmark'ları ayırt edilir (axe `landmark-unique`).
   */
  titleId?: string;
}) {
  const sectionId = (part: string) => `offering-${offering.offering_id}-${part}`;
  const labelledBy = (part: string) =>
    titleId ? `${sectionId(part)} ${titleId}` : sectionId(part);
  // Liste kartında bölümler teklif başlığının altındadır (WEB-124); ayrıntı sayfasında sayfa bölümüdür (taban `h2`).
  const subheading = titleId ? cardSubheadingClassName : undefined;
  const t = useTranslations('offerings');
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const a = offering.approval;
  const blocks = toRichBlocks(offering.description_json);
  return (
    <>
      <DescriptionList>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(offering.status)}>
            {t(`statuses.${offering.status}`)}
          </Badge>
        </dd>
        <dt>{t('fields.service')}</dt>
        <dd>{offering.service.name}</dd>
        <dt>{t('fields.unitPrice')}</dt>
        <dd>
          {t('fields.priceExclVat', {
            price: formatMoney(offering.unit_price_amount, offering.currency),
            vat: formatRateBp(offering.vat_rate_bp),
          })}
        </dd>
        {offering.buyer_fee_amount !== undefined ? (
          <>
            <dt>{t('fields.buyerFee')}</dt>
            <dd>{formatMoney(offering.buyer_fee_amount, offering.currency)}</dd>
          </>
        ) : null}
        <dt>{t('fields.remaining')}</dt>
        <dd>
          {offering.quantity_remaining === null
            ? t('fields.unlimited')
            : t('fields.units', { count: offering.quantity_remaining })}
        </dd>
        {offering.per_buyer_limit ? (
          <>
            <dt>{t('fields.perBuyerLimit')}</dt>
            <dd>{t('fields.units', { count: offering.per_buyer_limit })}</dd>
          </>
        ) : null}
        {offering.event ? (
          <>
            <dt>{t('fields.event')}</dt>
            <dd>
              {offering.event.title} (
              <time dateTime={offering.event.starts_at}>{when(offering.event.starts_at)}</time>)
            </dd>
          </>
        ) : null}
        {offering.sales_start_at ? (
          <>
            <dt>{t('fields.salesStartAt')}</dt>
            <dd>
              <time dateTime={offering.sales_start_at}>{when(offering.sales_start_at)}</time>
            </dd>
          </>
        ) : null}
        {offering.sales_end_at ? (
          <>
            <dt>{t('fields.salesEndAt')}</dt>
            <dd>
              <time dateTime={offering.sales_end_at}>{when(offering.sales_end_at)}</time>
            </dd>
          </>
        ) : null}
        {offering.fulfil_by ? (
          <>
            <dt>{t('fields.fulfilBy')}</dt>
            <dd>
              <time dateTime={offering.fulfil_by}>{when(offering.fulfil_by)}</time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {a ? (
        <SectionCard aria-labelledby={labelledBy('approval')}>
          <h2 id={sectionId('approval')} className={subheading}>
            {t('approval.title')}
          </h2>
          <p>{t(`approval.explain.${offering.status}`)}</p>
          <DescriptionList>
            <dt>{t('fields.sold')}</dt>
            <dd>
              {a.quantity_total === null
                ? t('fields.soldOfUnlimited', { sold: a.quantity_sold })
                : t('fields.soldOf', { sold: a.quantity_sold, total: a.quantity_total })}
            </dd>
            <dt>{t('fields.invoiceTrigger')}</dt>
            <dd>{t(`invoiceTriggers.${a.invoice_trigger}`)}</dd>
            {a.requires_university_approval ? (
              <>
                <dt>{t('fields.universityApproval')}</dt>
                <dd>
                  <Badge variant={statusBadgeVariant(a.university_approval_status)}>
                    {t(`universityStatuses.${a.university_approval_status}`)}
                  </Badge>
                </dd>
              </>
            ) : null}
            {a.blocked_sponsor_flags.length > 0 ? (
              <>
                <dt>{t('fields.blockedSponsorFlags')}</dt>
                <dd>
                  {a.blocked_sponsor_flags.map((flag) => t(`sponsorFlags.${flag}`)).join(', ')}
                </dd>
              </>
            ) : null}
            <dt>{t('approval.createdAt')}</dt>
            <dd>
              <time dateTime={a.created_at}>{when(a.created_at)}</time>
            </dd>
            {a.submitted_at ? (
              <>
                <dt>{t('approval.submittedAt')}</dt>
                <dd>
                  <time dateTime={a.submitted_at}>{when(a.submitted_at)}</time>
                </dd>
              </>
            ) : null}
            {a.university_decided_at ? (
              <>
                <dt>{t('approval.universityDecidedAt')}</dt>
                <dd>
                  <time dateTime={a.university_decided_at}>{when(a.university_decided_at)}</time>
                </dd>
              </>
            ) : null}
            {a.approved_at ? (
              <>
                <dt>{t('approval.approvedAt')}</dt>
                <dd>
                  <time dateTime={a.approved_at}>{when(a.approved_at)}</time>
                </dd>
              </>
            ) : null}
            {a.rejection_reason ? (
              <>
                <dt>{t('approval.rejectionReason')}</dt>
                <dd>{a.rejection_reason}</dd>
              </>
            ) : null}
            {a.cancelled_at ? (
              <>
                <dt>{t('approval.cancelledAt')}</dt>
                <dd>
                  <time dateTime={a.cancelled_at}>{when(a.cancelled_at)}</time>
                </dd>
              </>
            ) : null}
            {a.cancel_reason ? (
              <>
                <dt>{t('approval.cancelReason')}</dt>
                <dd>{a.cancel_reason}</dd>
              </>
            ) : null}
          </DescriptionList>
        </SectionCard>
      ) : null}
      <section aria-labelledby={labelledBy('deliverables')}>
        <h2 id={sectionId('deliverables')} className={subheading}>
          {t('fields.deliverables')}
        </h2>
        <CardList>
          {offering.deliverables.map((d) => (
            <CardListItem key={d.key}>{d.label}</CardListItem>
          ))}
        </CardList>
      </section>
      {blocks.length > 0 ? (
        <SectionCard aria-labelledby={labelledBy('description')}>
          <h2 id={sectionId('description')} className={subheading}>
            {t('fields.description')}
          </h2>
          <RichText blocks={blocks} />
        </SectionCard>
      ) : null}
    </>
  );
}
