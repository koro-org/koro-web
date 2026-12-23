'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { z } from 'zod';

import { ToggleSection } from '@/components/actions/toggle-section';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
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
  DisableTotpBody,
  EnrollTotpBody,
  RegenerateRecoveryCodesBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';

import { EMPTY_REAUTH, ReauthField, reauthSchema, useReauthLabels } from '../reauth';
import { AuthenticatorChange } from './authenticator-change';
import {
  type AuthenticatorSecret,
  AuthenticatorStep,
  RestartNotice,
  secretOf,
} from './authenticator-step';
import { usePhoneCodeRule } from './phone-code';

/**
 * İki adımlı doğrulama (TOTP). Kurulum: parola (06 H-46) → Go yeni sırrı **yalnız bu yanıtta** verir →
 * uygulamaya elle girilir → ilk kod + parola ile onay → on tek kullanımlık kurtarma kodu **bir kez** gösterilir. SMS
 * adımı açıksa onay mevcut numaraya gelen kodu da ister (BE-314, WEB-224); alan baştan görünür, kodsuz denenmez.
 * Açıkken: uygulamayı değiştir (`AuthenticatorChange`; MFA isteyen rolde de), kurtarma kodlarını yenile (TOTP kanıtı;
 * eski kodlar geçersiz) ya da kapat (TOTP kanıtı). MFA isteyen rolde kapatma formu yerine nedeni yazar; rol sayfa
 * açıkken geldiyse Go 409 `identity.mfa_required_by_role` döner, form aynı metni gösterir (WEB-228).
 *
 * Sır ve kodlar: yalnız bu bileşenin durumunda (bellek). Orval'ın **ham** istek fonksiyonları kullanılır (mutation
 * hook'u yanıtı TanStack önbelleğinde tutardı); URL'ye, tarayıcı deposuna, loga girmez; "kaydettim"
 * ya da sayfadan ayrılınca silinir. Anahtar ve QR `AuthenticatorStep`'te.
 */
type Codes = { codes: string[]; changed: boolean };

export function MfaSection({
  enabled,
  smsMfaEnabled = false,
  requiredByRole = false,
}: {
  enabled: boolean;
  /** `getMe.phone.sms_mfa_enabled`: yalnız uygulama kurulumunu etkiler. */
  smsMfaEnabled?: boolean;
  /** `getMe.mfa_required_by_role`: yalnız ekran ipucu, kararı Go verir. */
  requiredByRole?: boolean;
}) {
  const t = useTranslations('security.mfa');
  const tErrors = useTranslations('errors.identity');
  const router = useRouter();
  const title = useRef<HTMLHeadingElement>(null);
  const [codes, setCodes] = useState<Codes | null>(null);
  // Yeni uygulamanın sırrı ekrandayken bölümün öteki formları kalkar (kurulumdaki gibi tek iş).
  const [changing, setChanging] = useState(false);
  const [stopped, setStopped] = useState<{ spent: boolean }>();
  const show = (next: string[], changed: boolean) => {
    setChanging(false);
    setStopped(undefined);
    setCodes({ codes: next, changed });
  };
  const done = () => {
    setCodes(null);
    // Düğme kalkar; odak gövdeye düşmesin.
    title.current?.focus();
    router.refresh();
  };

  return (
    <SectionCard aria-labelledby="mfa-title">
      <h2 id="mfa-title" tabIndex={-1} ref={title}>
        {t('title')}
      </h2>
      <p>{enabled ? t('statusOn') : t('statusOff')}</p>
      {codes ? (
        <RecoveryCodes
          codes={codes.codes}
          note={codes.changed ? t('change.done') : undefined}
          onDone={done}
        />
      ) : enabled ? (
        <>
          <div role="status">
            {stopped ? (
              <p>
                {t('change.cancelled')}
                {stopped.spent ? ` ${t('change.spent')}` : null}
              </p>
            ) : null}
          </div>
          <div className="mb-6 [&>section]:mb-0">
            <ToggleSection label={t('change.title')}>
              {(close) => (
                <AuthenticatorChange
                  onStarted={() => {
                    setChanging(true);
                    setStopped(undefined);
                  }}
                  onStopped={({ cancelled, spent }) => {
                    setChanging(false);
                    setStopped(cancelled ? { spent } : undefined);
                  }}
                  onCodes={(next) => show(next, true)}
                  onClose={close}
                />
              )}
            </ToggleSection>
          </div>
          {changing ? null : (
            <>
              <RegenerateCodes onCodes={(next) => show(next, false)} />
              {requiredByRole ? (
                <p>{tErrors('mfa_required_by_role')}</p>
              ) : (
                <DisableMfa onDisabled={() => router.refresh()} />
              )}
            </>
          )}
        </>
      ) : (
        <MfaEnroll smsMfaEnabled={smsMfaEnabled} onCodes={(next) => show(next, false)} />
      )}
    </SectionCard>
  );
}

const enrollSchema = z.object({ reauth: reauthSchema(EnrollTotpBody.shape.reauth, 'password') });

function MfaEnroll({
  smsMfaEnabled,
  onCodes,
}: {
  smsMfaEnabled: boolean;
  onCodes: (codes: string[]) => void;
}) {
  const t = useTranslations('security.mfa');
  const { tk } = useKeyTranslator();
  const passwordLabels = useReauthLabels('password');
  const guard = useStepUpGuard();
  const [secret, setSecret] = useState<AuthenticatorSecret | null>(null);
  const [restarted, setRestarted] = useState(false);
  const phoneCode = usePhoneCodeRule('password', smsMfaEnabled);
  const startForm = useApiForm(enrollSchema, { reauth: EMPTY_REAUTH });

  if (!secret) {
    return (
      <>
        {restarted ? (
          <RestartNotice>
            <p>{tk('errors.identity.mfa_not_enrolled')}</p>
          </RestartNotice>
        ) : null}
        <p>{t('enrollIntro')}</p>
        <ApiForm
          id="mfa-enroll"
          form={startForm}
          labels={passwordLabels}
          submit={(data) => guard(async () => okData(await enrollTotp(data)))}
          onSuccess={(result) => {
            startForm.reset({ reauth: EMPTY_REAUTH });
            setRestarted(false);
            setSecret(secretOf(result));
          }}
        >
          <ReauthField kind="password" />
          <SubmitButton>{t('enrollSubmit')}</SubmitButton>
        </ApiForm>
      </>
    );
  }
  return (
    <AuthenticatorStep
      id="mfa-confirm"
      secret={secret}
      texts={{
        title: t('secretTitle'),
        intro: t('secretIntro'),
        code: t('code'),
        submit: t('confirmSubmit'),
        cancel: t('cancel'),
      }}
      phoneCode={phoneCode}
      confirm={async (data) => {
        try {
          return okData(await confirmTotp(data));
        } catch (error) {
          // SMS adımı kapalı hesapta ileti bugünkü gibi formda kalır.
          if (
            phoneCode.required &&
            error instanceof ApiError &&
            error.code === 'identity.mfa_not_enrolled'
          ) {
            setSecret(null);
            setRestarted(true);
          }
          throw error;
        }
      }}
      onCodes={(codes) => {
        setSecret(null);
        onCodes(codes);
      }}
      onCancel={() => setSecret(null)}
    >
      <p>{t('secretOnce')}</p>
    </AuthenticatorStep>
  );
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

/** Kurtarma kodları: bir kez gösterilir; "kaydettim" ile bellekten de silinir. `note`: işlemin sonucu. */
function RecoveryCodes({
  codes,
  note,
  onDone,
}: {
  codes: readonly string[];
  note?: string;
  onDone: () => void;
}) {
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
      {note ? <p>{note}</p> : null}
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
