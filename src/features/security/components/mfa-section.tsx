'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { QrCode } from '@/components/qr-code';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  confirmTotp,
  disableTotp,
  enrollTotp,
  regenerateRecoveryCodes,
} from '@/lib/api/generated/endpoints/identity/identity';
import {
  ConfirmTotpBody,
  DisableTotpBody,
  EnrollTotpBody,
  RegenerateRecoveryCodesBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { EMPTY_REAUTH, ReauthField, reauthSchema, useReauthLabels } from '../reauth';

/**
 * İki adımlı doğrulama (TOTP). Kurulum: parola (06 H-46) → Go yeni sırrı **yalnız bu yanıtta** verir →
 * uygulamaya elle girilir → ilk kod + parola ile onay → on tek kullanımlık kurtarma kodu **bir kez** gösterilir.
 * Açıkken: kurtarma kodlarını yenile (TOTP kanıtı; eski kodlar geçersiz) ya da kapat (TOTP kanıtı; MFA isteyen rolde
 * Go 409 `identity.mfa_required_by_role`).
 *
 * Sır ve kodlar: yalnız bu bileşenin durumunda (bellek). Orval'ın **ham** istek fonksiyonları kullanılır (mutation
 * hook'u yanıtı TanStack önbelleğinde tutardı); URL'ye, tarayıcı deposuna, loga girmez; "kaydettim"
 * ya da sayfadan ayrılınca silinir. `otpauth://` URI'si yalnız tarayıcıda QR olarak çizilir (`QrCode`, Q-19); bağlantı
 * (`href`) ya da metin olarak sayfaya girmez. Elle giriş için anahtar ayrıca gösterilir.
 */
type Secret = { secret: string; uri: string };

export function MfaSection({ enabled }: { enabled: boolean }) {
  const t = useTranslations('security.mfa');
  const router = useRouter();
  const [codes, setCodes] = useState<string[] | null>(null);
  const done = () => {
    setCodes(null);
    router.refresh();
  };

  return (
    <SectionCard aria-labelledby="mfa-title">
      <h2 id="mfa-title">{t('title')}</h2>
      <p>{enabled ? t('statusOn') : t('statusOff')}</p>
      {codes ? (
        <RecoveryCodes codes={codes} onDone={done} />
      ) : enabled ? (
        <>
          <RegenerateCodes onCodes={setCodes} />
          <DisableMfa onDisabled={() => router.refresh()} />
        </>
      ) : (
        <MfaEnroll onCodes={setCodes} />
      )}
    </SectionCard>
  );
}

const enrollSchema = z.object({ reauth: reauthSchema(EnrollTotpBody.shape.reauth, 'password') });
const confirmSchema = z.object({
  code: filled(ConfirmTotpBody.shape.code),
  reauth: reauthSchema(ConfirmTotpBody.shape.reauth, 'password'),
});

function MfaEnroll({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const t = useTranslations('security.mfa');
  const tSecurity = useTranslations('security');
  const passwordLabels = useReauthLabels('password');
  const guard = useStepUpGuard();
  const [secret, setSecret] = useState<Secret | null>(null);
  const startForm = useApiForm(enrollSchema, { reauth: EMPTY_REAUTH });
  const confirmForm = useApiForm(confirmSchema, { code: '', reauth: EMPTY_REAUTH });

  if (!secret) {
    return (
      <>
        <p>{t('enrollIntro')}</p>
        <ApiForm
          id="mfa-enroll"
          form={startForm}
          labels={passwordLabels}
          submit={(data) => guard(async () => okData(await enrollTotp(data)))}
          onSuccess={(result) => {
            startForm.reset({ reauth: EMPTY_REAUTH });
            setSecret({ secret: result.secret_base32, uri: result.otpauth_uri });
          }}
        >
          <ReauthField kind="password" />
          <SubmitButton>{t('enrollSubmit')}</SubmitButton>
        </ApiForm>
      </>
    );
  }
  return (
    <>
      <h3 tabIndex={-1} ref={focusOnMount}>
        {t('secretTitle')}
      </h3>
      <p>{t('secretIntro')}</p>
      <QrCode value={secret.uri} label={t('qrLabel')} />
      <p>
        {t('secretLabel')} <code translate="no">{groupSecret(secret.secret)}</code>
      </p>
      <p>{t('secretOnce')}</p>
      <p>{tSecurity('secondStepNote')}</p>
      <ApiForm
        id="mfa-confirm"
        form={confirmForm}
        labels={{ code: t('code'), ...passwordLabels }}
        submit={(data) => guard(async () => okData(await confirmTotp(data)))}
        onSuccess={(result) => {
          confirmForm.reset({ code: '', reauth: EMPTY_REAUTH });
          setSecret(null);
          onCodes(result.recovery_codes);
        }}
      >
        <TextField
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          spellCheck={false}
          autoCapitalize="off"
          required
        />
        <ReauthField kind="password" />
        <SubmitButton>{t('confirmSubmit')}</SubmitButton>
      </ApiForm>
      <p>
        <button
          type="button"
          onClick={() => setSecret(null)}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('cancel')}
        </button>
      </p>
    </>
  );
}

/** `ABCD EFGH …`: elle girişte okunabilirlik için dörtlü gruplar (değer değişmez). */
export function groupSecret(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

const regenerateSchema = z.object({
  reauth: reauthSchema(RegenerateRecoveryCodesBody.shape.reauth, 'totp'),
});
const disableSchema = z.object({ reauth: reauthSchema(DisableTotpBody.shape.reauth, 'totp') });

function RegenerateCodes({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const t = useTranslations('security.mfa');
  const tSecurity = useTranslations('security');
  const totpLabels = useReauthLabels('totp');
  const guard = useStepUpGuard();
  const form = useApiForm(regenerateSchema, { reauth: EMPTY_REAUTH });
  return (
    <SectionCard aria-labelledby="mfa-regenerate-title">
      <h3 id="mfa-regenerate-title">{t('regenerateTitle')}</h3>
      <p>{t('regenerateIntro')}</p>
      <p>{tSecurity('secondStepNote')}</p>
      <ApiForm
        id="mfa-regenerate"
        form={form}
        labels={totpLabels}
        submit={(data) => guard(async () => okData(await regenerateRecoveryCodes(data)))}
        onSuccess={(result) => {
          form.reset({ reauth: EMPTY_REAUTH });
          onCodes(result.recovery_codes);
        }}
      >
        <ReauthField kind="totp" />
        <SubmitButton>{t('regenerateSubmit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

function DisableMfa({ onDisabled }: { onDisabled: () => void }) {
  const t = useTranslations('security.mfa');
  const tSecurity = useTranslations('security');
  const totpLabels = useReauthLabels('totp');
  const guard = useStepUpGuard();
  const form = useApiForm(disableSchema, { reauth: EMPTY_REAUTH });
  return (
    <SectionCard aria-labelledby="mfa-disable-title">
      <h3 id="mfa-disable-title">{t('disableTitle')}</h3>
      <p>{t('disableIntro')}</p>
      <p>{tSecurity('secondStepNote')}</p>
      <ApiForm
        id="mfa-disable"
        form={form}
        labels={totpLabels}
        submit={(data) => guard(async () => okData(await disableTotp(data)))}
        onSuccess={onDisabled}
      >
        <ReauthField kind="totp" />
        <SubmitButton>{t('disableSubmit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

/** Kurtarma kodları: bir kez gösterilir; "kaydettim" ile bellekten de silinir. */
function RecoveryCodes({ codes, onDone }: { codes: readonly string[]; onDone: () => void }) {
  const t = useTranslations('security.mfa');
  return (
    <section
      role="status"
      aria-labelledby="mfa-codes-title"
      className="mb-4 rounded-lg border-2 border-warning-foreground/30 bg-warning p-4 text-warning-foreground"
    >
      <h3 id="mfa-codes-title" tabIndex={-1} ref={focusOnMount}>
        {t('codesTitle')}
      </h3>
      <p>{t('codesIntro')}</p>
      <ol translate="no">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <p>
        <button type="button" onClick={onDone} className={buttonVariants({ variant: 'outline' })}>
          {t('codesDone')}
        </button>
      </p>
    </section>
  );
}
