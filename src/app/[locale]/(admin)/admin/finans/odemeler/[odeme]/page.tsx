import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { ReplacePaymentEvidence } from '@/features/admin/finance/components/evidence-replace';
import { Eye, Field } from '@/features/admin/finance/components/eyes';
import { RECORD_PARAM } from '@/features/admin/finance/model';
import { PaymentRefunds } from '@/features/admin/finance/payments/components/payment-refunds';
import { getEnumLabel } from '@/features/admin/finance/server/labels';
import { toPaymentDetailView } from '@/features/admin/finance/view';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { evidenceDisplay } from '@/features/files/evidence';
import { fetchMine } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import {
  type adminGetPaymentResponse,
  getAdminGetPaymentUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import { isUuid } from '@/lib/ids';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('payment');

const F = ADMIN_PATHS.finance;

/**
 * Ödeme (WEB-017; `adminGetPayment`): Go'nun tutarı ve iade edilen kısmı, kaynak havale, siparişin kalem başına
 * bölüşümü (alacaklı payı / Koro payı; Go'nun tutarları, toplanmaz) ve bu ödemeden çekilen iadeler (hedef IBAN
 * maskeli) + yeni iade talebi. Doğrudan ödemenin kanıtı reddedilmiş ya da taranmamışsa durumu; reddedilmişse finans
 * yöneticisine yeniden yükleme (BE-154b; kanıtın indirme ucu yok).
 */
export default async function Page({ params }: AdminRouteParams<{ odeme: string }>) {
  const ctx = await openAdminPage(params);
  const { odeme } = await params;
  if (!isUuid(odeme)) notFound();
  return guardAdminPage(async () => {
    const [t, common, label, dto] = await Promise.all([
      getTranslations('admin.finance.payments'),
      getTranslations('admin.common'),
      getEnumLabel(),
      fetchMine<adminGetPaymentResponse>(getAdminGetPaymentUrl(odeme)),
    ]);
    const p = toPaymentDetailView(dto);
    const money = (amount: number) => formatMoney(amount, p.currency);
    return (
      <AdminPage
        title={t('detailTitle', { amount: money(p.amount), orderNo: p.order_no })}
        back={{ href: F.payments, label: t('back') }}
      >
        <DescriptionList>
          <dt>{t('fields.status')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(p.status)}>
              {t.has(`statuses.${p.status}`) ? t(`statuses.${p.status}`) : common('unknownStatus')}
            </Badge>
          </dd>
          <dt>{t('fields.provider')}</dt>
          <dd>{label('admin.finance.payments.providers', p.provider)}</dd>
          <dt>{t('fields.refunded')}</dt>
          <dd>{money(p.refunded_amount)}</dd>
          <Eye label={t('fields.captured')} by={p.captured_by} at={p.captured_at} me={ctx.userId} />
          <dt>{t('fields.order')}</dt>
          <dd>
            <Link href={F.order(p.order_id)}>{t('fields.orderLink', { orderNo: p.order_no })}</Link>
          </dd>
          {p.incoming_transfer_id ? (
            <>
              <dt>{t('fields.transfer')}</dt>
              <dd>
                <Link href={F.transfer(p.incoming_transfer_id)}>{t('fields.transferLink')}</Link>
              </dd>
            </>
          ) : null}
          <Field
            label={t('fields.evidence')}
            value={
              p.evidence_file_id && evidenceDisplay(p.evidence_file_state) !== 'download' ? (
                <EvidenceFile
                  purpose="transfer_receipt"
                  state={p.evidence_file_state}
                  download={null}
                  replace={
                    canHint(ctx.roles, 'transferManage') ? (
                      <ReplacePaymentEvidence paymentId={p.payment_id} />
                    ) : undefined
                  }
                />
              ) : undefined
            }
          />
        </DescriptionList>
        <LinkRow>
          <Link href={{ pathname: F.ledger, query: { [RECORD_PARAM]: p.payment_id } }}>
            {t('ledgerLink')}
          </Link>
        </LinkRow>
        <section aria-labelledby="payment-splits-title">
          <h2 id="payment-splits-title">{t('splitsTitle')}</h2>
          {p.splits.length === 0 ? <p>{t('noSplits')}</p> : null}
          <CardList>
            {p.splits.map((s) => (
              <CardListItem key={s.split_id}>
                <p>
                  <code>{s.order_line_id}</code>
                  {' · '}
                  {t('split', {
                    seller: money(s.seller_amount),
                    platform: money(s.platform_amount),
                  })}{' '}
                  <Badge variant={statusBadgeVariant(s.status)}>
                    {t.has(`splitStatuses.${s.status}`)
                      ? t(`splitStatuses.${s.status}`)
                      : common('unknownStatus')}
                  </Badge>
                </p>
              </CardListItem>
            ))}
          </CardList>
        </section>
        <PaymentRefunds
          paymentId={p.payment_id}
          currency={p.currency}
          lines={p.splits.map((s) => s.order_line_id)}
          refunds={p.refunds}
          me={ctx.userId}
          roles={ctx.roles}
          reauth={ctx.reauth}
        />
      </AdminPage>
    );
  });
}
