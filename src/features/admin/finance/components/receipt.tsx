'use client';

import { useTranslations } from 'next-intl';
import type { z } from 'zod';

import { FileField, TextField } from '@/components/forms/fields';
import {
  fileSchema,
  maxMegabytes,
  type SelfUploadPurpose,
  UPLOAD_RULES,
  uploadAndAttach,
} from '@/features/files/upload';
import { filled } from '@/lib/forms/schema';

/**
 * EFT kaydı (WEB-017): bankada yapılan transferin dekontu (`payout_receipt` / `refund_receipt`, çağıranın dosyası)
 * ve banka referansı. Dekont önce yüklenir (imzalı adrese doğrudan PUT, Go doğrular), kimliği adımın gövdesine
 * girer; adım başarısızsa bağlanmamış dosya silinir (`uploadAndAttach`).
 */
type ReceiptPurpose = Extract<SelfUploadPurpose, 'payout_receipt' | 'refund_receipt'>;

export function receiptShape(purpose: ReceiptPurpose, bankReference: z.ZodString) {
  return { receipt: fileSchema(purpose), bank_reference: filled(bankReference) };
}

export const RECEIPT_DEFAULTS = { bank_reference: '' };

export function useReceiptLabels() {
  const t = useTranslations('admin.finance.common.receipt');
  return { receipt: t('file'), bank_reference: t('bankReference') };
}

export function ReceiptFields({ purpose }: { purpose: ReceiptPurpose }) {
  const t = useTranslations('admin.finance.common.receipt');
  return (
    <>
      <FileField
        name="receipt"
        accept={UPLOAD_RULES[purpose].mime_types}
        hint={t('fileHint', { mb: maxMegabytes(purpose) })}
        required
      />
      <TextField
        name="bank_reference"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        hint={t('bankReferenceHint')}
        required
      />
    </>
  );
}

/** Dekontu yükleyip adımın isteğini dosya kimliğiyle gönderir. */
export function withReceipt<T>(
  receipt: File,
  purpose: ReceiptPurpose,
  send: (receiptFileId: string) => Promise<T>,
): Promise<T> {
  return uploadAndAttach(receipt, purpose, send);
}
