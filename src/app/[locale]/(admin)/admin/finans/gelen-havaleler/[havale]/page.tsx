import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { DateTime } from '@/features/admin/components/date-time';
import {
  ReplaceTransferReceipt,
  ReplaceTransferReturnReceipt,
} from '@/features/admin/finance/components/evidence-replace';
import { Eye, Field } from '@/features/admin/finance/components/eyes';
import { IbanReveal } from '@/features/admin/finance/components/iban-reveal';
import { confidenceKey } from '@/features/admin/finance/model';
import { getEnumLabel } from '@/features/admin/finance/server/labels';
import { TransferReceiptDownload } from '@/features/admin/finance/transfers/components/transfer-receipt';
import { TransferSteps } from '@/features/admin/finance/transfers/components/transfer-steps';
import { toTransferDetailView } from '@/features/admin/finance/view';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { evidenceDisplay } from '@/features/files/evidence';
import { fetchMine } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import {
  type adminGetIncomingTransferResponse,
  getAdminGetIncomingTransferUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import { isUuid } from '@/lib/ids';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('transfer');

const F = ADMIN_PATHS.finance;

/**
 * Gelen havale (WEB-017; `adminGetIncomingTransfer`): Go'nun tutarı, banka bilgileri (gönderici ve iade hedefi IBAN'ı
 * yalnız Go'nun maskeli değeri, BE-129; iade EFT'si için tam numara gerekçeyle `IbanReveal`, Q-27), dekont (yalnız tıklanınca), eşleştirme önerileri ve uyumu (`match_confidence`: yalnız gösterim, seçim/sıralama yok),
 * dört göz adımlarını atanlar ve finans yöneticisinin adımları. Dekont ve havale iadesinin dekontu reddedilmişse rozet;
 * finans yöneticisine yeniden yükleme (BE-154b; iade dekontunun indirme ucu yok, yalnız taranmamış/reddedilmiş durumu).
 */
export default async function Page({ params }: AdminRouteParams<{ havale: string }>) {
  const ctx = await openAdminPage(params);
  const { havale } = await params;
  if (!isUuid(havale)) notFound();
  return guardAdminPage(async () => {
    const [t, tStatus, tEntry, label, dto] = await Promise.all([
      getTranslations('admin.finance.transfers'),
      getTranslations('admin.finance.transfers.statuses'),
      getTranslations('admin.finance.transfers.entryMethods'),
      getEnumLabel(),
      fetchMine<adminGetIncomingTransferResponse>(getAdminGetIncomingTransferUrl(havale)),
    ]);
    const tr = toTransferDetailView(dto);
    const money = (amount: number) => formatMoney(amount, tr.currency);
    const canManage = canHint(ctx.roles, 'transferManage');
    const returnReceipt = tr.return?.receipt_file_state;
    return (
      <main id="main">
        <LinkRow>
          <Link href={F.transfers}>{t('back')}</Link>
        </LinkRow>
        <h1>{t('detailTitle', { amount: money(tr.amount) })}</h1>
        <p>{t(`explain.${tr.status}`)}</p>
        <DescriptionList>
          <dt>{t('fields.status')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(tr.status)}>{tStatus(tr.status)}</Badge>
          </dd>
          <dt>{t('fields.valueDate')}</dt>
          <dd>
            <DateTime iso={tr.value_date} date />
          </dd>
          <dt>{t('fields.description')}</dt>
          <dd>{tr.description}</dd>
          <dt>{t('fields.bankReference')}</dt>
          <dd>{tr.bank_reference}</dd>
          <Field label={t('fields.reference')} value={tr.extracted_order_no} />
          <Field label={t('fields.senderName')} value={tr.sender_name} />
          <Field
            label={t('fields.senderIban')}
            value={
              tr.sender_iban_masked ? (
                <>
                  {tr.sender_iban_masked}
                  <IbanReveal
                    target={{ kind: 'transfer', id: tr.transfer_id, field: 'sender' }}
                    roles={ctx.roles}
                  />
                </>
              ) : undefined
            }
          />
          <dt>{t('fields.entry')}</dt>
          <dd>{tEntry(tr.entry_method)}</dd>
          <Eye
            label={t('fields.enteredBy')}
            by={tr.entered_by}
            at={tr.created_at}
            me={ctx.userId}
          />
          <Eye
            label={t('fields.matchedBy')}
            by={tr.matched_by}
            at={tr.matched_at}
            me={ctx.userId}
          />
          <Field
            label={t('fields.matchedOrder')}
            value={
              tr.matched_order_id ? (
                <Link href={F.order(tr.matched_order_id)}>{t('fields.orderLink')}</Link>
              ) : undefined
            }
          />
          <Field label={t('fields.ignoreReason')} value={tr.ignore_reason} />
          <Field
            label={t('fields.receipt')}
            value={
              tr.receipt_file_id ? (
                <EvidenceFile
                  purpose="transfer_receipt"
                  state={tr.receipt_file_state}
                  download={<TransferReceiptDownload transferId={tr.transfer_id} />}
                  replace={
                    canManage ? <ReplaceTransferReceipt transferId={tr.transfer_id} /> : undefined
                  }
                />
              ) : undefined
            }
          />
        </DescriptionList>
        {tr.return ? (
          <SectionCard aria-labelledby="transfer-return-title">
            <h2 id="transfer-return-title">{t('returnTitle')}</h2>
            <DescriptionList>
              <Field label={t('fields.returnReason')} value={tr.return.reason} />
              <Field
                label={t('fields.targetIban')}
                value={
                  tr.return.target_iban_masked ? (
                    <>
                      {tr.return.target_iban_masked}
                      <IbanReveal
                        target={{ kind: 'transfer', id: tr.transfer_id, field: 'return_target' }}
                        roles={ctx.roles}
                      />
                    </>
                  ) : undefined
                }
              />
              <Eye
                label={t('fields.returnRequested')}
                by={tr.return.requested_by}
                at={tr.return.requested_at}
                me={ctx.userId}
              />
              <Eye
                label={t('fields.returnApproved')}
                by={tr.return.approved_by}
                at={tr.return.approved_at}
                me={ctx.userId}
              />
              <Field
                label={t('fields.returnedAt')}
                value={tr.return.returned_at ? <DateTime iso={tr.return.returned_at} /> : undefined}
              />
              <Field label={t('fields.returnBankReference')} value={tr.return.bank_reference} />
              <Field
                label={t('fields.returnReceipt')}
                value={
                  evidenceDisplay(returnReceipt) === 'download' ? undefined : (
                    <EvidenceFile
                      purpose="refund_receipt"
                      state={returnReceipt}
                      download={null}
                      replace={
                        canManage ? (
                          <ReplaceTransferReturnReceipt
                            transferId={tr.transfer_id}
                            reauth={ctx.reauth}
                          />
                        ) : undefined
                      }
                    />
                  )
                }
              />
            </DescriptionList>
          </SectionCard>
        ) : null}
        {tr.status === 'unmatched' ? (
          <section aria-labelledby="transfer-suggestions-title">
            <h2 id="transfer-suggestions-title">{t('suggestions.title')}</h2>
            <p>{t('suggestions.intro')}</p>
            {tr.suggestions.length === 0 ? <EmptyState title={t('suggestions.empty')} /> : null}
            <CardList>
              {tr.suggestions.map((s) => {
                const key = confidenceKey(s.match_confidence);
                return (
                  <CardListItem key={s.order_id}>
                    <p>
                      <Link href={F.order(s.order_id)}>
                        {t('suggestions.order', { orderNo: s.order_no })}
                      </Link>
                      {' · '}
                      {label('purchases.orderStatuses', s.order_status)}
                      {' · '}
                      {t('suggestions.due', { amount: money(s.amount_due_amount) })}
                      {' · '}
                      {key === 'unknown'
                        ? t('suggestions.confidenceRaw', { value: String(s.match_confidence) })
                        : t(`suggestions.confidence.${key}`)}
                    </p>
                  </CardListItem>
                );
              })}
            </CardList>
          </section>
        ) : null}
        <TransferSteps transfer={tr} me={ctx.userId} roles={ctx.roles} reauth={ctx.reauth} />
      </main>
    );
  });
}
