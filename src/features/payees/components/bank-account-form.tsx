'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { submitPayeeBankAccount } from '@/lib/api/generated/endpoints/parties/parties';
import { SubmitPayeeBankAccountBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { compactIban, isValidTrIban } from '../iban';

/**
 * Alacaklının banka hesabı başvurusu (`submitPayeeBankAccount`; WEB-012; 03 §5.13 `parties.bank_account.submit` S·R,
 * §6.1 dört göz). Aynı istekte yeniden doğrulama kanıtı (parola / TOTP) ve hesap kanıtı (`bank_account_evidence`:
 * hesap özeti ya da banka yazısı, org adına yüklenir). Başvuru `pending_verification` başlar; finans ekibinden biri
 * kontrol eder, **farklı** biri onaylar; o zamana kadar hesaba para gönderilmez (Go).
 *
 * IBAN güvenliği:
 * - istemcide yalnız biçim ön denetimi (`TR` + 24 rakam, mod-97); asıl denetim Go'da (422 `parties.iban_invalid`);
 * - tam IBAN yalnız girdide ve o isteğin gövdesindedir: sorgu/mutation önbelleği yok (ham istek), `Idempotency-Key`
 *   yok (anahtar tutucusu gövdenin kopyasını saklardı; çift başvuruyu Go 409 `parties.bank_account_pending` ile
 *   zaten reddeder), tarayıcı otomatik doldurma kapalı, başarıdan sonra form boşaltılır;
 * - sonuç ve liste yalnız Go'nun maskeli değerini gösterir.
 */
const B = SubmitPayeeBankAccountBody.shape;

export const IBAN_INVALID_KEY = 'payees.form.ibanInvalid';

const ibanSchema = B.iban.transform((raw, ctx): string => {
  const iban = compactIban(raw);
  if (!isValidTrIban(iban)) {
    ctx.addIssue({ code: 'custom', message: IBAN_INVALID_KEY });
    return z.NEVER;
  }
  return iban;
});

const EMPTY = { holder_name: '', bank_name: '', iban: '', reauth: EMPTY_REAUTH };

export function BankAccountForm({
  orgId,
  payeeId,
  reauth,
  pending,
}: {
  orgId: string;
  payeeId: string;
  reauth: ReauthKind;
  /** Bekleyen başvuru var (ipucu: Go yenisini 409 ile reddeder). */
  pending: boolean;
}) {
  const t = useTranslations('payees.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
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
        <p>{t('submittedBody', { iban: submitted })}</p>
      </ResultPanel>
    );
  }
  if (pending) return <p>{t('pendingNote')}</p>;
  return (
    <section aria-labelledby="bank-account-form-title">
      <h2 id="bank-account-form-title">{t('title')}</h2>
      <p>{t('intro')}</p>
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
          guard(() =>
            uploadAndAttach(
              values.evidence,
              'bank_account_evidence',
              async (fileId) =>
                okData(
                  await submitPayeeBankAccount(orgId, payeeId, {
                    holder_name: values.holder_name,
                    ...(values.bank_name ? { bank_name: values.bank_name } : {}),
                    iban: values.iban,
                    evidence_file_id: fileId,
                    reauth: values.reauth,
                  }),
                ),
              { orgId },
            ),
          )
        }
        onSuccess={(account) => {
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
    </section>
  );
}
