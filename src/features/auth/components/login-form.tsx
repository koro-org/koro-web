'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import {
  ResendControl,
  OneTimeCodeField,
  SmsSentNotice,
} from '@/features/sms/components/sms-parts';
import { LOGIN_MAX_SENDS, useSmsResend } from '@/features/sms/resend';
import { useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import {
  completeMfaLogin,
  resendEmailVerification,
  sendMfaLoginSms,
  useCreateSession,
} from '@/lib/api/generated/endpoints/identity/identity';
import type {
  SessionDTO,
  SessionDTOMfaMethodsItem,
  SMSCodeSentDTO,
} from '@/lib/api/generated/model';
import {
  CompleteMfaLoginBody,
  CreateSessionBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { withRateLimitMessage } from '@/lib/forms/problem-fields';
import { filled } from '@/lib/forms/schema';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { safeNextPath } from '@/lib/routes';

import { accountEmail, accountPassword } from '../account-fields';
import { rememberRegistration } from '../pending-registration';
import { ADDRESS_RATE_LIMITED } from '../rate-limit';
import { HesapBaslik, HesapMetin, metinDugmeClassName } from './hesap';

/**
 * Giriş (`createSession`) ve gerekirse MFA ikinci adımı (`completeMfaLogin`). Tarayıcı Go'yu aynı origin'den
 * çağırır; oturum cookie'sini (`__Host-koro_session`, HttpOnly) Go yazar, Next ve JS görmez.
 * MFA'lı hesapta Go oturum yerine `challenge_id` döner (5 dk; en çok 5 yanlış kod) ve kabul ettiği yöntemleri
 * (`mfa_methods`: `totp`, `recovery_code`, `sms`; BE-172); kimlik yalnız bellekte tutulur ve Go'nun verdiği biçimde
 * geri gönderilir. Hata iletileri Go'nun koduna göredir (`identity.invalid_credentials` hesabın var olup olmadığını
 * söylemez); istemci ek ipucu vermez.
 *
 * SMS (WEB-063): kod parola adımında gitmez; kullanıcı düğmeyle ister (`sendMfaLoginSms`, challenge başına en çok
 * `LOGIN_MAX_SENDS`, yeniden gönderme geri sayımlı, 429'da `Retry-After` kadar bekleme, süresiz 429'da baştan giriş).
 * Numara yalnız Go'nun maskeli ipucuyla. SMS ile açılan oturum MFA'lı sayılmaz: rol eyleminde Go 403
 * `authz.mfa_required` → mevcut `StepUpProvider` TOTP ister.
 * İkinci adım istekleri (kod taşır) Orval'ın ham fonksiyonlarıyla: kod TanStack `MutationCache`'e girmez.
 */
type MfaMode = 'totp' | 'recovery' | 'sms';
type Challenge = { id: string; modes: readonly MfaMode[]; phoneHint?: string };
type Step = { kind: 'password' } | { kind: 'mfa'; challenge: Challenge };

const MODE_OF: Readonly<Record<SessionDTOMfaMethodsItem, MfaMode>> = {
  totp: 'totp',
  recovery_code: 'recovery',
  sms: 'sms',
};
/** Ekran sırası: uygulamadaki kod, SMS, kurtarma kodu. */
const MODE_ORDER: readonly MfaMode[] = ['totp', 'sms', 'recovery'];
const LEGACY_MODES: readonly MfaMode[] = ['totp', 'recovery'];

/** Challenge'ın kabul ettiği yöntemler; alan yoksa (eski yanıt) ya da hiçbiri tanınmıyorsa TOTP + kurtarma kodu. */
export function mfaModes(methods: readonly string[] | undefined): readonly MfaMode[] {
  const known = new Set(
    (methods ?? []).flatMap((m) => (m in MODE_OF ? [MODE_OF[m as SessionDTOMfaMethodsItem]] : [])),
  );
  const modes = MODE_ORDER.filter((m) => known.has(m));
  return modes.length > 0 ? modes : LEGACY_MODES;
}

function challengeOf(session: SessionDTO): Challenge | undefined {
  if (!session.mfa_required || !session.challenge_id) return undefined;
  return {
    id: session.challenge_id,
    modes: mfaModes(session.mfa_methods),
    phoneHint: session.phone_hint,
  };
}

/**
 * `next`: girişten sonra gidilecek yol (`safeNextPath`). `onDone` verilirse yönlendirme yerine o çağrılır: giriş başka
 * bir sayfanın içindedir ve sayfa adresiyle (URL parçasıyla) birlikte yerinde kalır (davet kabulü, WEB-034).
 *
 * Görünüm (koro-design B12, WEB-110): `title` verilirse form sayfanın kendisidir: parola adımında başlık (`h1`) +
 * `intro` (etkinlikten gelindiyse özet) + form + `footer` (alt bağlantılar), iki adımlı doğrulamada başlık "Doğrulama
 * kodu" (`h1`, odak alır). `title` yoksa (davet sayfası) yalnız form; ikinci adımın başlığı `h2`. Go her reddi tek 401
 * ile verir (BE-269): formun altında her seferinde aynı "E-postanı doğrulamadıysan…" + "Doğrulama e-postasını yeniden
 * gönder" (`resendEmailVerification`, yazılan adresle; yanıt her zaman 202, sızıntı yok).
 */
export function LoginForm({
  next,
  onDone,
  title,
  intro,
  recovery,
  footer,
}: {
  next?: string;
  onDone?: () => void;
  title?: ReactNode;
  intro?: ReactNode;
  recovery?: ReactNode;
  footer?: ReactNode;
}) {
  const [step, setStep] = useState<Step>({ kind: 'password' });
  const router = useRouter();
  const done = () => {
    rememberRegistration();
    if (onDone) onDone();
    else router.replace(safeNextPath(next));
  };

  if (step.kind === 'mfa') {
    return (
      <MfaStep
        key={step.challenge.id}
        challenge={step.challenge}
        onDone={done}
        onRestart={() => setStep({ kind: 'password' })}
        page={title !== undefined}
      />
    );
  }
  return (
    <>
      {title !== undefined ? <HesapBaslik>{title}</HesapBaslik> : null}
      {intro}
      <PasswordStep
        recovery={recovery}
        onMfa={(challenge) => setStep({ kind: 'mfa', challenge })}
        onDone={done}
      />
      {footer}
    </>
  );
}

const passwordSchema = z.object({
  email: accountEmail(CreateSessionBody.shape.email),
  password: accountPassword(CreateSessionBody.shape.password),
});

function PasswordStep({
  recovery,
  onMfa,
  onDone,
}: {
  recovery?: ReactNode;
  onMfa: (challenge: Challenge) => void;
  onDone: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(passwordSchema, { email: '', password: '' });
  const { mutateAsync } = useCreateSession();
  // Go'nun 401 dediği adres (yalnız bellekte): yeniden gönderme düğmesi bununla.
  const [refused, setRefused] = useState<string>();
  return (
    <>
      <ApiForm
        errorFocus="firstField"
        id="login"
        form={form}
        labels={{ email: t('fields.email'), password: t('fields.password') }}
        submit={async (data) => {
          try {
            return okData(await mutateAsync({ data }));
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) setRefused(data.email);
            throw error;
          }
        }}
        onSuccess={(session) => {
          const challenge = challengeOf(session);
          if (challenge) onMfa(challenge);
          else onDone();
        }}
      >
        <TextField name="email" type="email" autoComplete="username" spellCheck={false} required />
        <TextField
          name="password"
          type="password"
          autoComplete="current-password"
          labelAction={recovery}
          required
        />
        <SubmitButton>{t('login.submit')}</SubmitButton>
      </ApiForm>
      {refused ? <ResendVerification key={refused} email={refused} /> : null}
    </>
  );
}

/**
 * Her 401'in altında aynı (Go nedeni söylemez; BE-269): hesabın var olduğunu ya da doğrulanmadığını belli etmez, gönderim
 * sonucu da koşullu cümledir.
 */
function ResendVerification({ email }: { email: string }) {
  const t = useTranslations('auth.login');
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const resend = async () => {
    const result = await action.run(() =>
      withRateLimitMessage(ADDRESS_RATE_LIMITED, resendEmailVerification({ email })),
    );
    if (result.ok) toast.info(t('verificationSent'));
  };
  return (
    <div className="flex flex-col gap-2">
      <HesapMetin>{t('unverifiedHint')}</HesapMetin>
      <button
        type="button"
        className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
        aria-disabled={action.blocked || undefined}
        onClick={() => {
          if (!action.blocked) void resend();
        }}
      >
        {t('resendVerification')}
      </button>
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
    </div>
  );
}

const SWITCH_LABEL = { totp: 'useTotp', recovery: 'useRecovery', sms: 'useSms' } as const;
const INTRO = { totp: 'totpIntro', recovery: 'recoveryIntro', sms: 'smsIntro' } as const;

function MfaStep({
  challenge,
  onDone,
  onRestart,
  page,
}: {
  challenge: Challenge;
  onDone: () => void;
  onRestart: () => void;
  /** Giriş sayfasının kendisi: başlık `h1`. */
  page: boolean;
}) {
  const t = useTranslations('auth.mfa');
  const [mode, setMode] = useState<MfaMode>(challenge.modes[0]!);
  // SMS durumu yöntem değişse de kalır: challenge başına sayaç ve geri sayım (Go'nun sınırıyla aynı).
  const [sent, setSent] = useState<SMSCodeSentDTO>();
  const sms = useSmsResend({
    send: async () => okData(await sendMfaLoginSms({ challenge_id: challenge.id })),
    max: LOGIN_MAX_SENDS,
    // Bekleme süresiz 429: bu giriş denemesinin kod sınırı doldu (BE-178), yalnız baştan giriş yardımcı olur.
    noWait: 'auth.mfa.smsRestart',
  });
  const sendSms = async () => {
    const result = await sms.run();
    if (result) setSent(result);
  };
  const others = challenge.modes.filter((m) => m !== mode);

  return (
    <section aria-labelledby="mfa-title" className="flex flex-col gap-5 [&>*]:my-0">
      {page ? (
        <HesapBaslik id="mfa-title" headingRef={focusOnMount}>
          {t('title')}
        </HesapBaslik>
      ) : (
        <h2 id="mfa-title" tabIndex={-1} ref={focusOnMount}>
          {t('title')}
        </h2>
      )}
      <HesapMetin>{t(INTRO[mode])}</HesapMetin>
      {mode !== 'sms' ? (
        <MfaCodeForm key={mode} mode={mode} challengeId={challenge.id} onDone={onDone} />
      ) : sent ? (
        <>
          <SmsSentNotice phoneHint={sent.phone_hint} expiresAt={sent.expires_at} focus />
          <MfaCodeForm mode="sms" challengeId={challenge.id} onDone={onDone} />
          <ResendControl
            state={sms}
            onResend={() => void sendSms()}
            exhausted={t('smsLimit', { max: LOGIN_MAX_SENDS })}
            buttonClassName={metinDugmeClassName}
          >
            {t('smsResend')}
          </ResendControl>
        </>
      ) : (
        <ResendControl
          state={sms}
          onResend={() => void sendSms()}
          exhausted={t('smsLimit', { max: LOGIN_MAX_SENDS })}
          buttonClassName={buttonVariants({ className: 'w-full' })}
        >
          {challenge.phoneHint ? t('smsSend', { phone: challenge.phoneHint }) : t('smsSendNoHint')}
        </ResendControl>
      )}
      {mode === 'sms' ? <HesapMetin>{t('smsNote')}</HesapMetin> : null}
      <ul className="m-0 flex list-none flex-col p-0">
        {others.map((other) => (
          <li key={other}>
            <button type="button" onClick={() => setMode(other)} className={metinDugmeClassName}>
              {t(SWITCH_LABEL[other])}
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={onRestart} className={metinDugmeClassName}>
            {t('restart')}
          </button>
        </li>
      </ul>
    </section>
  );
}

const codeSchemas = {
  totp: z.object({ code: filled(CompleteMfaLoginBody.shape.totp_code.unwrap()) }),
  recovery: z.object({ code: filled(CompleteMfaLoginBody.shape.recovery_code.unwrap()) }),
  sms: z.object({ code: filled(CompleteMfaLoginBody.shape.sms_code.unwrap()) }),
} as const;

const CODE_FIELD = { totp: 'totp_code', recovery: 'recovery_code', sms: 'sms_code' } as const;
const CODE_LABEL = { totp: 'totpCode', recovery: 'recoveryCode', sms: 'smsCode' } as const;

function MfaCodeForm({
  mode,
  challengeId,
  onDone,
}: {
  mode: MfaMode;
  challengeId: string;
  onDone: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(codeSchemas[mode], { code: '' });
  return (
    <ApiForm
      errorFocus="firstField"
      id={`mfa-${mode}`}
      form={form}
      labels={{ code: t(`fields.${CODE_LABEL[mode]}`) }}
      submit={async ({ code }) =>
        okData(await completeMfaLogin({ challenge_id: challengeId, [CODE_FIELD[mode]]: code }))
      }
      onSuccess={onDone}
    >
      {mode === 'recovery' ? (
        <TextField
          name="code"
          autoComplete="off"
          inputMode="text"
          spellCheck={false}
          autoCapitalize="off"
          required
        />
      ) : (
        <OneTimeCodeField />
      )}
      <SubmitButton>{t('mfa.submit')}</SubmitButton>
    </ApiForm>
  );
}
