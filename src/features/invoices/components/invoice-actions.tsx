'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useRouter } from '@/i18n/navigation';
import { downloadInvoicePdf, uploadInvoice } from '@/lib/api/generated/endpoints/billing/billing';
import { UploadInvoiceBody } from '@/lib/api/generated/zod/billing/billing.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Fatura belgesi (WEB-012; 03 §5.18):
 * - PDF indirme (`downloadInvoicePdf`): ≤ 5 dk imzalı adres yalnız tıklanınca, önbelleksiz (`openSignedDownload`).
 * - Belge yükleme (`uploadInvoice`; k29): alacaklının alıcıya kestiği hizmet faturasının PDF'i + numara + tarih + tür
 *   (`invoice_pdf` org adına yüklenir). Doğrulamayı **yükleyenden farklı** bir finans yöneticisi yapar (dört göz, Go).
 */
export function InvoicePdfDownload({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations('invoices');
  return (
    <ActionButton run={() => openSignedDownload(() => downloadInvoicePdf(invoiceId, NO_STORE))}>
      {t('downloadPdf')}
    </ActionButton>
  );
}

const B = UploadInvoiceBody.shape;
const DOCUMENT_TYPES = B.document_type.options;

const uploadSchema = z.object({
  pdf: fileSchema('invoice_pdf'),
  invoice_no: filled(B.invoice_no),
  issue_date: B.issue_date,
  document_type: B.document_type,
  ettn: blankAsUndefined(B.ettn),
});

export function InvoiceUploadForm({ orgId, invoiceId }: { orgId: string; invoiceId: string }) {
  const t = useTranslations('invoices.upload');
  const tTypes = useTranslations('invoices.documentTypes');
  const router = useRouter();
  const guard = useStepUpGuard();
  const form = useApiForm(uploadSchema, {
    invoice_no: '',
    issue_date: '',
    document_type: 'e_arsiv',
    ettn: '',
  });
  return (
    <section aria-labelledby="invoice-upload-title">
      <h2 id="invoice-upload-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <ApiForm
        id="invoice-upload"
        form={form}
        labels={{
          pdf: t('pdf'),
          invoice_no: t('invoiceNo'),
          issue_date: t('issueDate'),
          document_type: t('documentType'),
          ettn: t('ettn'),
        }}
        submit={({ pdf, ...values }) =>
          guard(() =>
            uploadAndAttach(
              pdf,
              'invoice_pdf',
              async (fileId) =>
                okData(
                  await uploadInvoice(invoiceId, {
                    invoice_no: values.invoice_no,
                    issue_date: values.issue_date,
                    document_type: values.document_type,
                    ...(values.ettn ? { ettn: values.ettn } : {}),
                    pdf_file_id: fileId,
                  }),
                ),
              { orgId },
            ),
          )
        }
        onSuccess={() => router.refresh()}
      >
        <FileField
          name="pdf"
          accept={UPLOAD_RULES.invoice_pdf.mime_types}
          hint={t('pdfHint', { mb: maxMegabytes('invoice_pdf') })}
          required
        />
        <TextField name="invoice_no" spellCheck={false} autoCapitalize="off" required />
        <TextField name="issue_date" type="date" hint={t('issueDateHint')} required />
        <RadioGroup
          name="document_type"
          options={DOCUMENT_TYPES.map((value) => ({ value, label: tTypes(value) }))}
          required
        />
        <TextField name="ettn" spellCheck={false} autoCapitalize="off" hint={t('ettnHint')} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
