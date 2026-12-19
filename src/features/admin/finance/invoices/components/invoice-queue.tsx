'use client';

import { ChevronRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { RadioGroup, TextAreaField } from '@/components/forms/fields';
import { FiltreBos } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkList } from '@/components/ui/link-row';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import {
  InvoicePdfDownload,
  InvoiceUploadForm,
  ReplaceInvoicePdf,
} from '@/features/invoices/components/invoice-actions';
import { InvoiceDetails } from '@/features/invoices/components/invoice-details';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminCancelInvoice,
  adminListInvoices,
  adminVerifyInvoice,
} from '@/lib/api/generated/endpoints/billing/billing';
import type { AdminListInvoicesParams, InvoiceAdminDTO } from '@/lib/api/generated/model';
import {
  AdminCancelInvoiceBody,
  AdminVerifyInvoiceBody,
} from '@/lib/api/generated/zod/billing/billing.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../../list';
import { canHint } from '../../../roles';
import { Eye, WaitingNote } from '../../components/eyes';
import { StepAction } from '../../components/step-action';
import { awaitsReverification, invoiceSteps } from '../../four-eyes';

/**
 * Faturalar (`adminListInvoices`, en yeni önce; 03 §5.18 `billing.invoice.*`; WEB-017). Ayrıntı WEB-012'nin
 * `InvoiceDetails`'iyle (Go'nun tutarları ve taraf kopyaları; hesap yok), PDF yalnız tıklanınca imzalı adresle.
 *
 * - **Doğrulama** (06 H-19; yalnız fin): yüklenen belgenin numarası, tarihi ve tutarları planla eşleşiyor mu: eşleşiyorsa
 *   `issued` (PDF alıcıya e-postalanır), eşleşmiyorsa not zorunlu `mismatch`. **Yükleyen doğrulayamaz:** kendi
 *   yüklediğin belgenin doğrulama düğmesi yoktur.
 * - Belge yükleme (Koro'nun düzenlediği faturalar; fin): WEB-012 formu, dosya çağıranın kendi dosyası.
 * - **İptal** (fin): düzenlenmemiş fatura iptal olur; düzenlenmiş fatura iptal edilir ve kredi notu planlanır (geri
 *   alınamaz: açık onay kutusu).
 * - **Reddedilmiş PDF** (BE-154b): rozet, indirme ve doğrulama yok; fin yeniden yükler (`ReplaceInvoicePdf`, kendi
 *   dosyası). Kesilmiş faturada yenilenen PDF "yeniden doğrulama bekliyor": yükleyenden farklı fin yalnız `issued`
 *   sonucuyla yeniden doğrular (`mismatch` Go'da 422; yanlış belge iptal + iade faturasıyla düzeltilir).
 */
const VERIFY = AdminVerifyInvoiceBody.shape;
const CANCEL = AdminCancelInvoiceBody.shape;

export function InvoiceQueue({
  params,
  first,
  me,
  roles,
}: {
  params: AdminListInvoicesParams;
  first: CursorPage<InvoiceAdminDTO>;
  me: string;
  roles: readonly string[];
}) {
  const t = useTranslations('admin.finance.invoices');
  const tInv = useTranslations('invoices');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<InvoiceAdminDTO>(first, (cursor) =>
    adminListInvoices({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  const canManage = canHint(roles, 'invoiceManage');
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? (
        params.kind || params.status || params.order_id || params.payout_id ? (
          <FiltreBos
            title={t('emptyFiltered', { status: params.status ?? '', kind: params.kind ?? '' })}
            clearHref={ADMIN_PATHS.finance.invoices}
          />
        ) : (
          <EmptyState title={t('empty')} />
        )
      ) : null}
      <CardList>
        {pages.items.map((inv) => {
          const hint = invoiceSteps(inv, me);
          const verifyStep = hint.steps.find((s) => s === 'verify' || s === 'reverify');
          const results =
            verifyStep === 'reverify' ? (['issued'] as const) : (['issued', 'mismatch'] as const);
          const done = (message: string) => {
            setNotice(message);
            router.refresh();
          };
          return (
            <CardListItem key={inv.invoice_id}>
              <article aria-labelledby={`invoice-${inv.invoice_id}`}>
                <h2 id={`invoice-${inv.invoice_id}`}>
                  {tInv(`kinds.${inv.kind}`)} · {tInv(`statuses.${inv.status}`)} ·{' '}
                  {formatMoney(inv.total_amount, inv.currency)}
                </h2>
                <p>
                  {tInv('fields.partiesValue', {
                    issuer: inv.issuer_snapshot.title,
                    recipient: inv.recipient_snapshot.title,
                  })}
                  {inv.invoice_no ? ` · ${inv.invoice_no}` : null}
                </p>
                <DescriptionList>
                  <Eye label={t('uploaded')} by={inv.uploaded_by} me={me} />
                  <Eye label={t('verified')} by={inv.verified_by} at={inv.verified_at} me={me} />
                </DescriptionList>
                <LinkList className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
                  {inv.order_id ? (
                    <li>
                      <Link href={ADMIN_PATHS.finance.order(inv.order_id)}>{t('orderLink')}</Link>
                    </li>
                  ) : null}
                  {inv.payout_id ? (
                    <li>
                      <Link href={ADMIN_PATHS.finance.payout(inv.payout_id)}>
                        {t('payoutLink')}
                      </Link>
                    </li>
                  ) : null}
                </LinkList>
                <details className="group">
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm font-semibold text-primary group-open:mb-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8 [&::-webkit-details-marker]:hidden">
                    <ChevronRightIcon aria-hidden="true" className="size-4 group-open:rotate-90" />
                    {t('details')}
                  </summary>
                  <InvoiceDetails invoice={inv} />
                </details>
                {inv.has_pdf ? (
                  <EvidenceFile
                    purpose="invoice_pdf"
                    state={inv.pdf_file_state}
                    download={<InvoicePdfDownload invoiceId={inv.invoice_id} />}
                    replace={
                      canManage && hint.steps.includes('replacePdf') ? (
                        <ReplaceInvoicePdf invoiceId={inv.invoice_id} />
                      ) : undefined
                    }
                  />
                ) : null}
                {awaitsReverification(inv) ? <p>{tInv('reverifyPending')}</p> : null}
                {canManage ? <WaitingNote waiting={hint.waiting} /> : null}
                {canManage && verifyStep ? (
                  <StepAction
                    id={`invoice-${inv.invoice_id}-verify`}
                    label={t(verifyStep)}
                    intro={t(`${verifyStep}Intro`)}
                    schema={z
                      .object({ result: VERIFY.result, note: blankAsUndefined(VERIFY.note) })
                      .superRefine((v, ctx) => {
                        if (v.result === 'mismatch' && !v.note) {
                          ctx.addIssue({
                            code: 'custom',
                            path: ['note'],
                            message: FORM_ERROR_KEYS.required,
                          });
                        }
                      })}
                    defaults={{ result: 'issued', note: '' }}
                    labels={{ result: t('result'), note: t('note') }}
                    run={async (body, keyFor) =>
                      okData(
                        await adminVerifyInvoice(inv.invoice_id, body, { headers: keyFor(body) }),
                      )
                    }
                    onDone={(result) =>
                      done(t(`verified_${result.status === 'issued' ? 'issued' : 'mismatch'}`))
                    }
                  >
                    <RadioGroup
                      name="result"
                      options={results.map((value) => ({
                        value,
                        label: t(`results.${value}`),
                      }))}
                      required
                    />
                    <TextAreaField name="note" hint={t('noteHint')} rows={2} />
                  </StepAction>
                ) : null}
                {canManage && hint.steps.includes('upload') ? (
                  <InvoiceUploadForm
                    invoiceId={inv.invoice_id}
                    formId={`invoice-${inv.invoice_id}-upload`}
                  />
                ) : null}
                {canManage && hint.steps.includes('cancel') ? (
                  <StepAction
                    id={`invoice-${inv.invoice_id}-cancel`}
                    label={t('cancel')}
                    warning={{
                      text: t(inv.status === 'issued' ? 'cancelIssuedWarning' : 'cancelWarning'),
                      ack: t('ack'),
                    }}
                    schema={z.object({ reason: CANCEL.reason })}
                    defaults={{ reason: '' }}
                    labels={{ reason: t('reason') }}
                    run={async (body, keyFor) =>
                      okData(
                        await adminCancelInvoice(inv.invoice_id, body, { headers: keyFor(body) }),
                      )
                    }
                    onDone={(result) =>
                      done(result.credit_note ? t('cancelledWithCredit') : t('cancelled'))
                    }
                  >
                    <TextAreaField name="reason" hint={t('reasonHint')} rows={2} required />
                  </StepAction>
                ) : null}
              </article>
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
