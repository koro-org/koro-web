'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ToggleSection } from '@/components/actions/toggle-section';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import {
  OneTimeCodeField,
  ResendControl,
  SmsSentNotice,
} from '@/features/sms/components/sms-parts';
import { RESEND_SECONDS, smsSendError } from '@/features/sms/resend';
import { useCooldown } from '@/lib/forms/cooldown';
import { useRouter } from '@/i18n/navigation';
import {
  confirmPhoneVerification,
  disableSmsMfa,
  enableSmsMfa,
  removeMyPhone,
  startPhoneVerification,
} from '@/lib/api/generated/endpoints/identity/identity';
import type { PhoneDTO, SMSCodeSentDTO } from '@/lib/api/generated/model';
import {
  ConfirmPhoneVerificationBody,
  StartPhoneVerificationBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '../reauth';
import { PhoneCodeStep, phoneCodeField, phoneFactorSchema, usePhoneCodeRule } from './phone-code';
import { SmsReset } from './sms-reset';

/**
 * Telefon numarası ve SMS ile iki adımlı giriş (BE-172, WEB-063). Yalnız Go SMS'i sunuyorsa (`getMe.sms_available`)
 * görünür. Numara ekleme/değiştirme: numara + yeniden doğrulama kanıtı (parola; TOTP'lu hesapta TOTP, 03 §6.2) →
 * `startPhoneVerification` → SMS kodu → `confirmPhoneVerification` (kod kanıttır, R istemez). Kaldırma ve SMS ikinci
 * adımını aç/kapat R ister. MFA zorunlu rol SMS adımını açamaz: form yerine nedeni yazar, açık kalmış adım kapatılabilir
 * (WEB-228); rol sayfa açıkken geldiyse Go 409 `identity.sms_mfa_not_allowed` döner, form aynı metni gösterir.
 *
 * Numara yalnız Go'nun maskeli ipucuyla gösterilir (`number_hint`, `phone_hint`); tam numara API'de yoktur. Kullanıcının
 * yazdığı numara yalnız formun belleğinde durur (yeniden gönderimde tekrar yazılmasın diye) ve doğrulanınca ya da
 * vazgeçilince silinir. Bütün uçlar Orval'ın ham fonksiyonlarıyla (numara, kod ve kanıt TanStack önbelleğine girmez).
 * BE-186 (WEB-074): SMS adımı açık ve kanıt parolaysa değiştir/kaldır/SMS adımını kapat mevcut numaraya kod da ister
 * (`PhoneCodeStep`); SMS ile parola sıfırlama tercihi `SmsReset`, numara değişince ve SMS adımı açılınca kapanır.
 */
export function PhoneSection({
  available,
  phone,
  reauth,
  mfaRequiredByRole = false,
}: {
  available: boolean;
  phone?: PhoneDTO;
  reauth: ReauthKind;
  /** `getMe.mfa_required_by_role`: yalnız ekran ipucu, kararı Go verir. */
  mfaRequiredByRole?: boolean;
}) {
  const t = useTranslations('security.phone');
  const format = useFormatter();
  const router = useRouter();
  const [notice, setNotice] = useState<
    | 'verified'
    | 'verifiedResetOff'
    | 'removed'
    | 'smsMfaOn'
    | 'smsMfaOnResetOff'
    | 'smsMfaOff'
    | 'smsResetOn'
    | 'smsResetOff'
  >();
  if (!available) return null;

  const changed = (what: NonNullable<typeof notice>) => {
    setNotice(what);
    router.refresh();
  };

  return (
    <SectionCard aria-labelledby="phone-title">
      <h2 id="phone-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      {notice ? <p role="status">{t(`notices.${notice}`)}</p> : null}
      {phone ? (
        <p>
          {t('current')} <span translate="no">{phone.number_hint}</span>
          {' · '}
          {t('verifiedAt')}{' '}
          <time dateTime={phone.verified_at}>
            {format.dateTime(new Date(phone.verified_at), { dateStyle: 'medium' })}
          </time>
        </p>
      ) : (
        <p>{t('none')}</p>
      )}
      {phone ? (
        <>
          {/* Açılan form kartı bütün satırı kaplar; alttaki kartla boşluk kabındır. */}
          <div className="mb-6 flex flex-wrap gap-3 [&>section]:mb-0 [&>section]:min-w-0 [&>section]:basis-full [&>section+section]:mt-3">
            <ToggleSection label={t('change')}>
              {(close) => (
                <PhoneVerification
                  reauth={reauth}
                  title={t('change')}
                  smsMfaEnabled={phone.sms_mfa_enabled}
                  onCancel={close}
                  // Aynı numara yeniden doğrulanırsa tercih değişmez; yanıt söyler.
                  onVerified={(result) =>
                    changed(
                      phone.sms_reset_enabled && !result.sms_reset_enabled
                        ? 'verifiedResetOff'
                        : 'verified',
                    )
                  }
                />
              )}
            </ToggleSection>
            <ToggleSection label={t('remove.open')}>
              {(close) => (
                <RemovePhone
                  reauth={reauth}
                  smsMfaEnabled={phone.sms_mfa_enabled}
                  onCancel={close}
                  onRemoved={() => changed('removed')}
                />
              )}
            </ToggleSection>
          </div>
          <SmsMfa
            key={String(phone.sms_mfa_enabled)}
            enabled={phone.sms_mfa_enabled}
            resetEnabled={phone.sms_reset_enabled}
            requiredByRole={mfaRequiredByRole}
            reauth={reauth}
            onChanged={(on) =>
              changed(!on ? 'smsMfaOff' : phone.sms_reset_enabled ? 'smsMfaOnResetOff' : 'smsMfaOn')
            }
          />
          <SmsReset
            key={String(phone.sms_reset_enabled)}
            phone={phone}
            reauth={reauth}
            onChanged={(on) => changed(on ? 'smsResetOn' : 'smsResetOff')}
          />
        </>
      ) : (
        <PhoneVerification
          reauth={reauth}
          title={t('add')}
          smsMfaEnabled={false}
          onVerified={() => changed('verified')}
        />
      )}
    </SectionCard>
  );
}

const startSchema = (kind: ReauthKind, codeRequired: boolean) =>
  z.object({
    phone: filled(StartPhoneVerificationBody.shape.phone),
    reauth: reauthSchema(StartPhoneVerificationBody.shape.reauth, kind),
    phone_code: phoneCodeField(codeRequired),
  });
const confirmSchema = z.object({ code: filled(ConfirmPhoneVerificationBody.shape.code) });

function PhoneVerification({
  reauth,
  title,
  smsMfaEnabled,
  onVerified,
  onCancel,
}: {
  reauth: ReauthKind;
  title: string;
  smsMfaEnabled: boolean;
  onVerified: (result: PhoneDTO) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations('security.phone');
  const tSecurity = useTranslations('security');
  const reauthLabels = useReauthLabels(reauth);
  const guard = useStepUpGuard();
  const cooldown = useCooldown();
  const [sent, setSent] = useState<SMSCodeSentDTO>();
  const phoneCode = usePhoneCodeRule(reauth, smsMfaEnabled);
  const startForm = useApiForm(startSchema(reauth, phoneCode.required), {
    phone: '',
    reauth: EMPTY_REAUTH,
    phone_code: '',
  });
  const confirmForm = useApiForm(confirmSchema, { code: '' });

  const forget = () => {
    startForm.reset({ phone: '', reauth: EMPTY_REAUTH, phone_code: '' });
    confirmForm.reset({ code: '' });
    setSent(undefined);
  };

  if (!sent) {
    return (
      <SectionCard aria-labelledby="phone-start-title">
        <h3 id="phone-start-title">{title}</h3>
        {smsMfaEnabled ? <p>{tSecurity('secondStepNote')}</p> : null}
        <ApiForm
          id="phone-start"
          form={startForm}
          labels={{ phone: t('number'), ...reauthLabels, ...phoneCode.labels }}
          submit={async (data) => {
            try {
              return await guard(() =>
                phoneCode.run(
                  async () => okData(await startPhoneVerification(data)),
                  () => startForm.setValue('phone_code', ''),
                ),
              );
            } catch (error) {
              throw smsSendError(error);
            }
          }}
          onSuccess={(result) => {
            // Numara yeniden gönderim için formda kalır; kanıt ve mevcut numaranın kodu her istekte baştan istenir.
            startForm.resetField('reauth', { defaultValue: EMPTY_REAUTH });
            startForm.resetField('phone_code', { defaultValue: '' });
            cooldown.start(RESEND_SECONDS);
            setSent(result);
          }}
        >
          <TextField
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            spellCheck={false}
            hint={t('numberHint')}
            required
          />
          <ReauthField kind={reauth} />
          <PhoneCodeStep rule={phoneCode} reauth={reauth} />
          <SubmitButton>{t('send')}</SubmitButton>
        </ApiForm>
        {onCancel ? (
          <p>
            <button
              type="button"
              className={buttonVariants({ variant: 'outline' })}
              onClick={() => {
                forget();
                onCancel();
              }}
            >
              {t('cancel')}
            </button>
          </p>
        ) : null}
      </SectionCard>
    );
  }

  return (
    <SectionCard aria-labelledby="phone-code-title">
      <h3 id="phone-code-title" tabIndex={-1} ref={focusOnMount}>
        {t('codeTitle')}
      </h3>
      <SmsSentNotice phoneHint={sent.phone_hint} expiresAt={sent.expires_at} />
      <ApiForm
        id="phone-confirm"
        form={confirmForm}
        labels={{ code: t('code') }}
        submit={(data) => guard(async () => okData(await confirmPhoneVerification(data)))}
        onSuccess={(result) => {
          forget();
          onVerified(result);
          onCancel?.();
        }}
      >
        <OneTimeCodeField />
        <SubmitButton>{t('confirm')}</SubmitButton>
      </ApiForm>
      <ResendControl
        state={{ left: cooldown.left, pending: false }}
        onResend={() => {
          confirmForm.reset({ code: '' });
          setSent(undefined);
        }}
      >
        {t('resend')}
      </ResendControl>
      <p>
        <button
          type="button"
          className={buttonVariants({ variant: 'outline' })}
          onClick={() => {
            forget();
            onCancel?.();
          }}
        >
          {t('cancel')}
        </button>
      </p>
    </SectionCard>
  );
}

function RemovePhone({
  reauth,
  smsMfaEnabled,
  onCancel,
  onRemoved,
}: {
  reauth: ReauthKind;
  smsMfaEnabled: boolean;
  onCancel: () => void;
  onRemoved: () => void;
}) {
  const t = useTranslations('security.phone.remove');
  const tSecurity = useTranslations('security');
  const reauthLabels = useReauthLabels(reauth);
  const guard = useStepUpGuard();
  const phoneCode = usePhoneCodeRule(reauth, smsMfaEnabled);
  const form = useApiForm(phoneFactorSchema(reauth, phoneCode.required), {
    reauth: EMPTY_REAUTH,
    phone_code: '',
  });
  return (
    <SectionCard aria-labelledby="phone-remove-title">
      <h3 id="phone-remove-title" tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h3>
      <p>{t('intro')}</p>
      {smsMfaEnabled ? <p>{tSecurity('secondStepNote')}</p> : null}
      <ApiForm
        id="phone-remove"
        form={form}
        labels={{ ...reauthLabels, ...phoneCode.labels }}
        submit={(data) =>
          guard(() =>
            phoneCode.run(
              async () => okData(await removeMyPhone(data)),
              () => form.setValue('phone_code', ''),
            ),
          )
        }
        onSuccess={onRemoved}
      >
        <ReauthField kind={reauth} />
        <PhoneCodeStep rule={phoneCode} reauth={reauth} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
      <p>
        <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={onCancel}>
          {t('cancel')}
        </button>
      </p>
    </SectionCard>
  );
}

function SmsMfa({
  enabled,
  resetEnabled,
  requiredByRole,
  reauth,
  onChanged,
}: {
  enabled: boolean;
  resetEnabled: boolean;
  requiredByRole: boolean;
  reauth: ReauthKind;
  onChanged: (enabled: boolean) => void;
}) {
  const t = useTranslations('security.smsMfa');
  const tErrors = useTranslations('errors.identity');
  const tSecurity = useTranslations('security');
  const reauthLabels = useReauthLabels(reauth);
  const guard = useStepUpGuard();
  const phoneCode = usePhoneCodeRule(reauth, enabled);
  const form = useApiForm(phoneFactorSchema(reauth, phoneCode.required), {
    reauth: EMPTY_REAUTH,
    phone_code: '',
  });
  if (!enabled && requiredByRole) {
    return (
      <SectionCard aria-labelledby="sms-mfa-title">
        <h3 id="sms-mfa-title">{t('title')}</h3>
        <p>{t('statusOff')}</p>
        <p>{tErrors('sms_mfa_not_allowed')}</p>
      </SectionCard>
    );
  }

  return (
    <SectionCard aria-labelledby="sms-mfa-title">
      <h3 id="sms-mfa-title">{t('title')}</h3>
      <p>{enabled ? t('statusOn') : t('statusOff')}</p>
      <p>{t('risk')}</p>
      {!enabled && resetEnabled ? <p>{t('resetWarning')}</p> : null}
      <p>{tSecurity('secondStepNote')}</p>
      <ApiForm
        id="sms-mfa"
        form={form}
        labels={{ ...reauthLabels, ...phoneCode.labels }}
        submit={(data) =>
          guard(() =>
            phoneCode.run(
              async () =>
                okData(
                  await (enabled ? disableSmsMfa(data) : enableSmsMfa({ reauth: data.reauth })),
                ),
              () => form.setValue('phone_code', ''),
            ),
          )
        }
        onSuccess={() => onChanged(!enabled)}
      >
        <ReauthField kind={reauth} />
        <PhoneCodeStep rule={phoneCode} reauth={reauth} />
        <SubmitButton>{enabled ? t('disable') : t('enable')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
