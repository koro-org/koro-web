'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { FileField, SelectField, TextAreaField, TextField } from '@/components/forms/fields';
import { SectionCard } from '@/components/ui/card';
import {
  maxMegabytes,
  optionalFileSchema,
  UPLOAD_ERROR_KEYS,
  UPLOAD_RULES,
  uploadAndAttach,
} from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { trIbanSchema } from '@/features/payees/iban';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminCreateIncomingTransfer,
  adminImportIncomingTransfers,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { ImportResultDTO } from '@/lib/api/generated/model';
import {
  AdminCreateIncomingTransferBody,
  AdminImportIncomingTransfersBody,
} from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { bodyDigest } from '@/lib/idempotency';
import { moneyInputSchema } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { StepForm } from '../../components/step-action';

/**
 * Havale girişi (03 §5.16 `payments.transfer.create`, yalnız fin; WEB-017): bankada görülen havalenin elle kaydı ya da
 * hesap özetinin CSV içe aktarımı. Havale onaylı bir Koro tahsilat hesabına eşleşmemiş girer; açıklamadaki referans
 * kodu Go'da ayıklanır, öneriler havale sayfasındadır (eşleştirme kendiliğinden yapılmaz).
 *
 * - Tutar TL girdisinden kuruşa basamak işlemiyle (`moneyInputSchema`); değer tarihi gelecekte olamaz (Go).
 * - Gönderici IBAN'ı isteğe bağlı: biçim + mod-97 ön denetimi, otomatik doldurma kapalı; tam değer yalnız girdide ve
 *   isteğin gövdesinde. `Idempotency-Key` gövdenin özetine bağlı (`bodyDigest`: tutucuda IBAN kopyası yok) ve yanıtı
 *   kaybolan kayıtta dekont yeniden yüklenmez (`useUploadKeeper`): yeniden deneme Go'nun ilk yanıtını alır, 409
 *   `payments.duplicate_bank_reference` yalnız gerçekten ikinci kayıttadır (WEB-137). Dekont (`transfer_receipt`)
 *   isteğe bağlı.
 * - CSV metni tarayıcıda okunur (en çok 1 MiB, 2000 satır; dosya yüklenmez), uç `Idempotency-Key` ister (anahtar
 *   tutucusu gövdeyi yalnız bu bileşenin belleğinde tutar, başarıda sıfırlanır). Sonuç satır satır: içe aktarıldı /
 *   yineleme / reddedildi (Go'nun nedeni; satırın değeri yazılmaz).
 */
export type CollectionAccountOption = { account_id: string; label: string };

const C = AdminCreateIncomingTransferBody.shape;
const I = AdminImportIncomingTransfersBody.shape;

const createSchema = z.object({
  collection_account_id: C.collection_account_id,
  value_date: C.value_date,
  amount: moneyInputSchema(C.amount),
  bank_reference: filled(C.bank_reference),
  description: filled(C.description),
  sender_name: blankAsUndefined(C.sender_name),
  sender_iban: blankAsUndefined(trIbanSchema(C.sender_iban.unwrap()).optional()),
  receipt: optionalFileSchema('transfer_receipt'),
});

const CSV_TYPES = ['text/csv', 'text/plain', 'application/vnd.ms-excel', ''];
const MAX_CSV_BYTES = 1024 * 1024;

const csvFile = z.custom<FileList>().transform((list, ctx): File => {
  const file = list && typeof list === 'object' && 'length' in list ? list[0] : undefined;
  if (!file) {
    ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.required });
    return z.NEVER;
  }
  if (!CSV_TYPES.includes(file.type)) {
    ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.type });
    return z.NEVER;
  }
  if (file.size < 1 || file.size > MAX_CSV_BYTES) {
    ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.size });
    return z.NEVER;
  }
  return file;
});

const importSchema = z.object({ collection_account_id: I.collection_account_id, csv: csvFile });

export function TransferEntry({ accounts }: { accounts: readonly CollectionAccountOption[] }) {
  const t = useTranslations('admin.finance.transfers.entry');
  const router = useRouter();
  const [created, setCreated] = useState<string>();
  const [imported, setImported] = useState<ImportResultDTO>();
  const uploads = useUploadKeeper();
  if (accounts.length === 0) return <p>{t('noAccount')}</p>;
  const options = accounts.map((a) => ({ value: a.account_id, label: a.label }));
  const first = accounts[0]!.account_id;
  return (
    <>
      <SectionCard aria-labelledby="transfer-create-title">
        <h2 id="transfer-create-title">{t('createTitle')}</h2>
        <p role="status">
          {created ? (
            <>
              {t('created')}{' '}
              <Link href={ADMIN_PATHS.finance.transfer(created)}>{t('createdLink')}</Link>
            </>
          ) : null}
        </p>
        <StepForm
          id="transfer-create"
          submitLabel={t('create')}
          schema={createSchema}
          defaults={{
            collection_account_id: first,
            value_date: '',
            amount: '',
            bank_reference: '',
            description: '',
            sender_name: '',
            sender_iban: '',
          }}
          labels={{
            collection_account_id: t('account'),
            value_date: t('valueDate'),
            amount: t('amount'),
            bank_reference: t('bankReference'),
            description: t('description'),
            sender_name: t('senderName'),
            sender_iban: t('senderIban'),
            receipt: t('receipt'),
          }}
          run={async ({ receipt, ...values }, keyFor) => {
            const transfer = {
              collection_account_id: values.collection_account_id,
              value_date: values.value_date,
              amount: values.amount,
              bank_reference: values.bank_reference,
              description: values.description,
              ...(values.sender_name ? { sender_name: values.sender_name } : {}),
              ...(values.sender_iban ? { sender_iban: values.sender_iban } : {}),
            };
            const send = async (receiptFileId?: string) => {
              const body = {
                ...transfer,
                ...(receiptFileId ? { receipt_file_id: receiptFileId } : {}),
              };
              const headers = keyFor(await bodyDigest(body));
              return okData(await adminCreateIncomingTransfer(body, { headers }));
            };
            if (!receipt) return send();
            return uploadAndAttach(receipt, 'transfer_receipt', send, {
              keeper: uploads.begin(await bodyDigest(transfer), [receipt]),
            });
          }}
          onDone={(transfer) => {
            setCreated(transfer.transfer_id);
            router.refresh();
          }}
        >
          <SelectField name="collection_account_id" options={options} required />
          <TextField name="value_date" type="date" required />
          <TextField name="amount" inputMode="decimal" hint={t('amountHint')} required />
          <TextField
            name="bank_reference"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            required
          />
          <TextAreaField name="description" hint={t('descriptionHint')} rows={2} required />
          <TextField name="sender_name" autoComplete="off" />
          <TextField
            name="sender_iban"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('senderIbanHint')}
          />
          <FileField
            name="receipt"
            accept={UPLOAD_RULES.transfer_receipt.mime_types}
            hint={t('receiptHint', { mb: maxMegabytes('transfer_receipt') })}
          />
        </StepForm>
      </SectionCard>
      <SectionCard aria-labelledby="transfer-import-title">
        <h2 id="transfer-import-title">{t('importTitle')}</h2>
        <p>{t('importIntro')}</p>
        <StepForm
          id="transfer-import"
          submitLabel={t('import')}
          schema={importSchema}
          defaults={{ collection_account_id: first }}
          labels={{ collection_account_id: t('account'), csv: t('csv') }}
          run={async ({ collection_account_id, csv: file }, keyFor) => {
            const csv = await file.text();
            const parsed = I.csv.safeParse(csv);
            if (!parsed.success)
              throw new FormMessageError('admin.finance.transfers.entry.csvInvalid');
            const body = { collection_account_id, csv };
            return okData(await adminImportIncomingTransfers(body, { headers: keyFor(body) }));
          }}
          onDone={(result) => {
            setImported(result);
            router.refresh();
          }}
        >
          <SelectField name="collection_account_id" options={options} required />
          <FileField name="csv" accept={['.csv', 'text/csv']} hint={t('csvHint')} required />
        </StepForm>
        {imported ? <ImportResult result={imported} /> : null}
      </SectionCard>
    </>
  );
}

function ImportResult({ result }: { result: ImportResultDTO }) {
  const t = useTranslations('admin.finance.transfers.entry');
  return (
    <SectionCard aria-labelledby="transfer-import-result" aria-live="polite">
      <h3 id="transfer-import-result">
        {t('importResult', {
          imported: result.imported,
          duplicates: result.duplicates,
          rejected: result.rejected,
        })}
      </h3>
      <ul>
        {result.rows
          .filter((row) => row.outcome !== 'imported')
          .map((row) => (
            <li key={row.line}>
              {t(`outcomes.${row.outcome}`, { line: row.line })}
              {row.error ? ` · ${row.error}` : null}
            </li>
          ))}
      </ul>
    </SectionCard>
  );
}
