'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import {
  useCompleteMfaLogin,
  useCreateSession,
} from '@/lib/api/generated/endpoints/identity/identity';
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
 * MFA'lı hesapta Go oturum yerine `challenge_id` döner (5 dk; en çok 5 yanlış kod); kimlik yalnız bellekte tutulur
 * ve Go'nun verdiği biçimde geri gönderilir. Hata iletileri Go'nun koduna göredir (`identity.invalid_credentials`
 * hesabın var olup olmadığını söylemez); istemci ek ipucu vermez.
 */
type Step = { kind: 'password' } | { kind: 'mfa'; challengeId: string };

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
        challengeId={step.challengeId}
        onDone={done}
        onRestart={() => setStep({ kind: 'password' })}
      />
    );
  }
  return (
    <PasswordStep onMfa={(challengeId) => setStep({ kind: 'mfa', challengeId })} onDone={done} />
  );
}

const passwordSchema = z.object({
  email: filled(CreateSessionBody.shape.email),
  password: CreateSessionBody.shape.password,
});

function PasswordStep({
  onMfa,
  onDone,
}: {
  onMfa: (challengeId: string) => void;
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
      onSuccess={(session) =>
        session.mfa_required && session.challenge_id ? onMfa(session.challenge_id) : onDone()
      }
    >
      <TextField name="email" type="email" autoComplete="username" spellCheck={false} required />
      <TextField name="password" type="password" autoComplete="current-password" required />
      <SubmitButton>{t('login.submit')}</SubmitButton>
    </ApiForm>
  );
}

type MfaMode = 'totp' | 'recovery';

function MfaStep({
  challengeId,
  onDone,
  onRestart,
}: {
  challengeId: string;
  onDone: () => void;
  onRestart: () => void;
}) {
  const t = useTranslations('auth.mfa');
  const [mode, setMode] = useState<MfaMode>('totp');
  return (
    <section aria-labelledby="mfa-title">
      <h2 id="mfa-title" tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h2>
      <p>{t(mode === 'totp' ? 'totpIntro' : 'recoveryIntro')}</p>
      <MfaCodeForm key={mode} mode={mode} challengeId={challengeId} onDone={onDone} />
      <p>
        <button
          type="button"
          onClick={() => setMode(mode === 'totp' ? 'recovery' : 'totp')}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t(mode === 'totp' ? 'useRecovery' : 'useTotp')}
        </button>
      </p>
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
} as const;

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
  const { mutateAsync } = useCompleteMfaLogin();
  const totp = mode === 'totp';
  return (
    <ApiForm
      id={`mfa-${mode}`}
      form={form}
      labels={{ code: t(totp ? 'fields.totpCode' : 'fields.recoveryCode') }}
      submit={async ({ code }) =>
        okData(
          await mutateAsync({
            data: totp
              ? { challenge_id: challengeId, totp_code: code }
              : { challenge_id: challengeId, recovery_code: code },
          }),
        )
      }
      onSuccess={onDone}
    >
      <TextField
        name="code"
        autoComplete={totp ? 'one-time-code' : 'off'}
        inputMode={totp ? 'numeric' : 'text'}
        spellCheck={false}
        autoCapitalize="off"
        required
      />
      <SubmitButton>{t('mfa.submit')}</SubmitButton>
    </ApiForm>
  );
}
