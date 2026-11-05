'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import {
  ResendControl,
  OneTimeCodeField,
  SmsSentNotice,
} from '@/features/sms/components/sms-parts';
import { LOGIN_MAX_SENDS, useSmsResend } from '@/features/sms/resend';
import { useRouter } from '@/i18n/navigation';
import {
  completeMfaLogin,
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
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { safeNextPath } from '@/lib/routes';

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
 */
export function LoginForm({ next, onDone }: { next?: string; onDone?: () => void }) {
  const [step, setStep] = useState<Step>({ kind: 'password' });
  const router = useRouter();
  const done = onDone ?? (() => router.replace(safeNextPath(next)));

  if (step.kind === 'mfa') {
    return (
      <MfaStep
        key={step.challenge.id}
        challenge={step.challenge}
        onDone={done}
        onRestart={() => setStep({ kind: 'password' })}
      />
    );
  }
  return <PasswordStep onMfa={(challenge) => setStep({ kind: 'mfa', challenge })} onDone={done} />;
}

const passwordSchema = z.object({
  email: filled(CreateSessionBody.shape.email),
  password: CreateSessionBody.shape.password,
});

function PasswordStep({
  onMfa,
  onDone,
}: {
  onMfa: (challenge: Challenge) => void;
  onDone: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(passwordSchema, { email: '', password: '' });
  const { mutateAsync } = useCreateSession();
  return (
    <ApiForm
      id="login"
      form={form}
      labels={{ email: t('fields.email'), password: t('fields.password') }}
      submit={async (data) => okData(await mutateAsync({ data }))}
      onSuccess={(session) => {
        const challenge = challengeOf(session);
        if (challenge) onMfa(challenge);
        else onDone();
      }}
    >
      <TextField name="email" type="email" autoComplete="username" spellCheck={false} required />
      <TextField name="password" type="password" autoComplete="current-password" required />
      <SubmitButton>{t('login.submit')}</SubmitButton>
    </ApiForm>
  );
}

const SWITCH_LABEL = { totp: 'useTotp', recovery: 'useRecovery', sms: 'useSms' } as const;
const INTRO = { totp: 'totpIntro', recovery: 'recoveryIntro', sms: 'smsIntro' } as const;

function MfaStep({
  challenge,
  onDone,
  onRestart,
}: {
  challenge: Challenge;
  onDone: () => void;
  onRestart: () => void;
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
    <section aria-labelledby="mfa-title">
      <h2 id="mfa-title" tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h2>
      <p>{t(INTRO[mode])}</p>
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
          >
            {t('smsResend')}
          </ResendControl>
        </>
      ) : (
        <ResendControl
          state={sms}
          onResend={() => void sendSms()}
          exhausted={t('smsLimit', { max: LOGIN_MAX_SENDS })}
        >
          {challenge.phoneHint ? t('smsSend', { phone: challenge.phoneHint }) : t('smsSendNoHint')}
        </ResendControl>
      )}
      {mode === 'sms' ? <p>{t('smsNote')}</p> : null}
      {others.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {others.map((other) => (
            <li key={other}>
              <button
                type="button"
                onClick={() => setMode(other)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t(SWITCH_LABEL[other])}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p>
        {t('restartHint')}{' '}
        <button
          type="button"
          onClick={onRestart}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('restart')}
        </button>
      </p>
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
