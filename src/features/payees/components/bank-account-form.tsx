'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminSubmitBankAccount,
  submitPayeeBankAccount,
} from '@/lib/api/generated/endpoints/parties/parties';
import { SubmitPayeeBankAccountBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { bodyDigest, useIdempotencyKeeper } from '@/lib/idempotency';

import { trIbanSchema } from '../iban';

/**
 * Alacaklının banka hesabı başvurusu (`submitPayeeBankAccount`; WEB-012; 03 §5.13 `parties.bank_account.submit` S·R,
 * §6.1 dört göz). Aynı istekte yeniden doğrulama kanıtı (parola / TOTP) ve hesap kanıtı (`bank_account_evidence`:
 * hesap özeti ya da banka yazısı, org adına yüklenir). Başvuru `pending_verification` başlar; finans ekibinden biri
 * kontrol eder, **farklı** biri onaylar; o zamana kadar hesaba para gönderilmez (Go).
 *
 * IBAN güvenliği:
 * - istemcide yalnız biçim ön denetimi (`TR` + 24 rakam, mod-97); asıl denetim Go'da (422 `parties.iban_invalid`);
 * - tam IBAN yalnız girdide ve o isteğin gövdesindedir: sorgu/mutation önbelleği yok (ham istek), `Idempotency-Key`
 *   yok (kuruluş yüzeyi; çift başvuruyu Go 409 `parties.bank_account_pending` ile
 *   zaten reddeder), tarayıcı otomatik doldurma kapalı, başarıdan sonra form boşaltılır;
 * - sonuç ve liste yalnız Go'nun maskeli değerini gösterir.
 *
 * Finans yönetimi (WEB-017, `surface="admin"`) aynı formu `adminSubmitBankAccount` ile kullanır: başvuran yönetici
 * 1. gözdür, hesap `pending_approval` başlar ve **farklı** bir yönetici onaylar; kanıt yine alacaklının org'u adına.
 * Yönetim `Idempotency-Key` gönderir (WEB-137): anahtar hesabın özetine bağlı (`bodyDigest`; tutucuda IBAN ya da kanıt
 * yok), yanıtı kaybolan başvuru aynı kanıt dosyasıyla yinelenir ve Go ilk yanıtı verir.
 */
const B = SubmitPayeeBankAccountBody.shape;

const ibanSchema = trIbanSchema(B.iban);

const EMPTY = { holder_name: '', bank_name: '', iban: '', reauth: EMPTY_REAUTH };

export function BankAccountForm({
  orgId,
  payeeId,
  reauth,
  pending,
  surface = 'org',
}: {
  orgId: string;
  payeeId: string;
  reauth: ReauthKind;
  /** Bekleyen başvuru var (ipucu: Go yenisini 409 ile reddeder). */
  pending: boolean;
  surface?: 'org' | 'admin';
}) {
  const t = useTranslations('payees.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const [submitted, setSubmitted] = useState<string>();
  const schema = useMemo(
    () =>
      z.object({
        holder_name: filled(B.holder_name),
        bank_name: blankAsUndefined(B.bank_name),
        iban: ibanSchema,
        evidence: fileSchema('bank_account_evidence'),
        reauth: reauthSchema(B.reauth, reauth),
      }),
    [reauth],
  );
  const form = useApiForm(schema, EMPTY);

  if (submitted) {
    return (
      <ResultPanel title={t('submittedTitle')}>
        <p>
          {t(surface === 'admin' ? 'adminSubmittedBody' : 'submittedBody', { iban: submitted })}
        </p>
      </ResultPanel>
    );
  }
  if (pending) return <p>{t('pendingNote')}</p>;
  return (
    <SectionCard aria-labelledby="bank-account-form-title">
      <h2 id="bank-account-form-title">{t('title')}</h2>
      <p>{t(surface === 'admin' ? 'adminIntro' : 'intro')}</p>
      <ApiForm
        id="bank-account"
        form={form}
        labels={{
          holder_name: t('holderName'),
          bank_name: t('bankName'),
          iban: t('iban'),
          evidence: t('evidence'),
          ...reauthLabels,
        }}
        submit={(values) =>
          guard(async () => {
            const { evidence, reauth: proof } = values;
            const account = {
              holder_name: values.holder_name,
              ...(values.bank_name ? { bank_name: values.bank_name } : {}),
              iban: values.iban,
            };
            if (surface === 'org') {
              return uploadAndAttach(
                evidence,
                'bank_account_evidence',
                async (fileId) => {
                  const body = { ...account, evidence_file_id: fileId, reauth: proof };
                  return okData(await submitPayeeBankAccount(orgId, payeeId, body));
                },
                { orgId },
              );
            }
            return uploadAndAttach(
              evidence,
              'bank_account_evidence',
              async (fileId) => {
                const command = { ...account, evidence_file_id: fileId };
                const headers = idempotency.headers(await bodyDigest(command));
                return okData(
                  await adminSubmitBankAccount(payeeId, { ...command, reauth: proof }, { headers }),
                );
              },
              { orgId, keeper: uploads.begin(await bodyDigest(account), [evidence]) },
            );
          })
        }
        onSuccess={(account) => {
          idempotency.reset();
          form.reset(EMPTY);
          setSubmitted(account.iban_masked);
          router.refresh();
        }}
      >
        <TextField name="holder_name" hint={t('holderNameHint')} required />
        <TextField name="bank_name" />
        <TextField
          name="iban"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          hint={t('ibanHint')}
          required
        />
        <FileField
          name="evidence"
          accept={UPLOAD_RULES.bank_account_evidence.mime_types}
          hint={t('evidenceHint', { mb: maxMegabytes('bank_account_evidence') })}
          required
        />
        <ReauthField kind={reauth} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
