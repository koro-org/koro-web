'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useRouter } from '@/i18n/navigation';
import {
  downloadInvoicePdf,
  replaceInvoicePdf,
  uploadInvoice,
} from '@/lib/api/generated/endpoints/billing/billing';
import type { ReplacePDFInputBody } from '@/lib/api/generated/model';
import { UploadInvoiceBody } from '@/lib/api/generated/zod/billing/billing.zod';
import { okData } from '@/lib/api/http';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Fatura belgesi (WEB-012; 03 §5.18):
 * - PDF indirme (`downloadInvoicePdf`): ≤ 5 dk imzalı adres yalnız tıklanınca, önbelleksiz (`openSignedDownload`);
 *   kaydın tarafı olan personele 403 → düğmenin yanında taraf notu (BE-254, BE-256, `partyErrors`; yüklemede de).
 * - Belge yükleme (`uploadInvoice`; k29): alacaklının alıcıya kestiği hizmet faturasının PDF'i + numara + tarih + tür
 *   (`invoice_pdf` org adına yüklenir). Doğrulamayı **yükleyenden farklı** bir finans yöneticisi yapar (dört göz, Go).
 * - Reddedilmiş PDF'i yenileme (`replaceInvoicePdf`, BE-154b; `billing.invoice.upload` k29): düzenleyen org (org adına)
 *   ya da finans (kendi dosyası). Numara, ETTN, tarih, tutar, taraflar değişmez; doğrulama sıfırlanır, kesilmiş faturada
 *   finans yeniden doğrular ve o zamana dek PDF'i yalnız yükleyen taraf ile finans görür.
 */
/** Fatura PDF'ini açar: imzalı adres yalnız tıklanınca, önbelleksiz (tek çağrı yeri; şirketin fatura tablosu da bunu kullanır). */
export const openInvoicePdf = (invoiceId: string) =>
  openSignedDownload(() => downloadInvoicePdf(invoiceId, NO_STORE));

export function InvoicePdfDownload({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations('invoices');
  return (
    <ProblemAudienceProvider audience="party">
      <ActionButton run={() => openInvoicePdf(invoiceId)}>{t('downloadPdf')}</ActionButton>
    </ProblemAudienceProvider>
  );
}

export function ReplaceInvoicePdf({ invoiceId, orgId }: { invoiceId: string; orgId?: string }) {
  const send = async (fileId: string, keyFor: (body: unknown) => Record<string, string>) => {
    const body: ReplacePDFInputBody = { pdf_file_id: fileId };
    return okData(await replaceInvoicePdf(invoiceId, body, { headers: keyFor(body) }));
  };
  return (
    <ProblemAudienceProvider audience="party">
      <ReplaceEvidence
        id={`invoice-${invoiceId}-replace-pdf`}
        target={
          orgId === undefined ? { purpose: 'invoice_pdf' } : { purpose: 'invoice_pdf', orgId }
        }
        send={send}
      />
    </ProblemAudienceProvider>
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

/** `orgId` verilirse belge org adına yüklenir (satıcı paneli); verilmezse çağıranın dosyasıdır (finans yönetimi, WEB-017). */
export function InvoiceUploadForm({
  orgId,
  invoiceId,
  formId = 'invoice-upload',
}: {
  orgId?: string;
  invoiceId: string;
  /** Aynı sayfada birden çok form varsa ayrı kimlik (finans kuyruğu). */
  formId?: string;
}) {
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
    <SectionCard aria-labelledby={`${formId}-title`}>
      <h2 id={`${formId}-title`}>{t('title')}</h2>
      <p>{t('intro')}</p>
      <ProblemAudienceProvider audience="party">
        <ApiForm
          id={formId}
          form={form}
          labels={{
            pdf: t('pdf'),
            invoice_no: t('invoiceNo'),
            issue_date: t('issueDate'),
            document_type: t('documentType'),
            ettn: t('ettn'),
          }}
          submit={({ pdf, ...values }) =>
            guard(() => {
              const attach = async (fileId: string) =>
                okData(
                  await uploadInvoice(invoiceId, {
                    invoice_no: values.invoice_no,
                    issue_date: values.issue_date,
                    document_type: values.document_type,
                    ...(values.ettn ? { ettn: values.ettn } : {}),
                    pdf_file_id: fileId,
                  }),
                );
              return orgId
                ? uploadAndAttach(pdf, 'invoice_pdf', attach, { orgId })
                : uploadAndAttach(pdf, 'invoice_pdf', attach);
            })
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
      </ProblemAudienceProvider>
    </SectionCard>
  );
}
