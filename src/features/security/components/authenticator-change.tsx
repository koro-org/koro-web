'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useRouter } from '@/i18n/navigation';
import {
  confirmTotpChange,
  startTotpChange,
} from '@/lib/api/generated/endpoints/identity/identity';
import { StartTotpChangeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import { ReauthField, useReauthLabels } from '../reauth';
import { type AuthenticatorSecret, AuthenticatorStep, secretOf } from './authenticator-step';

/**
 * Doğrulama uygulamasını değiştirme (BE-311, WEB-221): parola + eski uygulamanın kodu ya da bir kurtarma kodu → yeni
 * sır (QR + elle giriş) → yeni uygulamanın kodu + parola → on yeni kurtarma kodu (`onCodes`). Eski uygulama onaya kadar
 * geçerlidir; Vazgeç, sayfadan ayrılma ve süre dolması hiçbir şeyi değiştirmez. Yalnız başlarken verilen kurtarma kodu
 * geri gelmez, ekran bunu önceden ve sonra söyler.
 *
 * Sır, kodlar ve parola yalnız bu bileşenin durumunda ve isteğin gövdesinde (ham Orval; `secrets.test.ts`); parola iki
 * adım arasında tutulmaz. Kanıt reddinde hangi parçanın yanlış olduğu yazılmaz (Go da söylemez).
 */
type Proof = 'app' | 'recovery';
type Change = { secret: AuthenticatorSecret; expiresAt: string; lifetime?: number };

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : undefined);

export function AuthenticatorChange({
  onStarted,
  onStopped,
  onCodes,
  onClose,
}: {
  /** Yeni sır ekranda. */
  onStarted: () => void;
  /** Sır bırakıldı; `cancelled`: kişi vazgeçti (süre dolması değil), `spent`: başlarken kurtarma kodu harcandı. */
  onStopped: (how: { cancelled: boolean; spent: boolean }) => void;
  onCodes: (codes: string[]) => void;
  onClose: () => void;
}) {
  const [proof, setProof] = useState<Proof>('app');
  const [change, setChange] = useState<Change>();
  const [restarted, setRestarted] = useState<{ spent: boolean }>();
  const spent = proof === 'recovery';

  return (
    <SectionCard aria-labelledby="mfa-change-title">
      {change ? (
        <ConfirmChange
          change={change}
          onCodes={onCodes}
          onRestart={() => {
            setChange(undefined);
            setRestarted({ spent });
            onStopped({ cancelled: false, spent });
          }}
          onCancel={() => {
            onStopped({ cancelled: true, spent });
            onClose();
          }}
        />
      ) : (
        <StartChange
          proof={proof}
          onProof={setProof}
          restarted={restarted}
          onStarted={(next) => {
            setChange(next);
            onStarted();
          }}
          onCancel={onClose}
        />
      )}
    </SectionCard>
  );
}

const R = StartTotpChangeBody.shape.reauth.unwrap().shape;
const unused = z.string().transform(() => undefined);
const startSchema = (proof: Proof) =>
  z.object({
    reauth: z.object({
      password: filled(R.password.unwrap()),
      totp_code: proof === 'app' ? filled(R.totp_code.unwrap()) : unused,
      recovery_code: proof === 'recovery' ? filled(R.recovery_code.unwrap()) : unused,
    }),
  });
const EMPTY_PROOF = { password: '', totp_code: '', recovery_code: '' };

function StartChange({
  proof,
  onProof,
  restarted,
  onStarted,
  onCancel,
}: {
  proof: Proof;
  onProof: (proof: Proof) => void;
  /** Önceki değişiklik düştü; `spent`: onu başlatan kurtarma kodu harcandı (yöntem sonra değişse de). */
  restarted?: { spent: boolean };
  onStarted: (change: Change) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('security.mfa.change');
  const passwordLabels = useReauthLabels('password');
  const guard = useStepUpGuard();
  const router = useRouter();
  const form = useApiForm(startSchema(proof), { reauth: EMPTY_PROOF });
  const field = proof === 'app' ? 'reauth.totp_code' : 'reauth.recovery_code';

  // Yöntem değişince odak yeni kod alanında: ipucu (kurtarma kodunun harcanacağı) alanla birlikte okunur.
  const switched = useRef(false);
  const { setFocus } = form;
  useEffect(() => {
    if (switched.current) setFocus(field);
  }, [field, setFocus]);

  return (
    <>
      <h3 id="mfa-change-title" tabIndex={-1} ref={restarted ? undefined : focusOnMount}>
        {t('title')}
      </h3>
      {restarted ? (
        <Notice role="alert" variant="warning" className="mb-4" tabIndex={-1} ref={focusOnMount}>
          <p>{t('restarted')}</p>
          {restarted.spent ? <p>{t('spentRestart')}</p> : null}
        </Notice>
      ) : null}
      <p>{t('intro')}</p>
      <p>{t('oldStays')}</p>
      <ApiForm
        id="mfa-change"
        form={form}
        labels={{
          ...passwordLabels,
          [field]: proof === 'app' ? t('oldCode') : t('recoveryCode'),
        }}
        submit={async (data) => {
          try {
            return await guard(async () => {
              const response = await startTotpChange(data);
              const result = okData(response);
              return {
                secret: secretOf(result),
                expiresAt: result.expires_at,
                lifetime: lifetimeOf(result.expires_at, response.headers.get('date')),
              };
            });
          } catch (error) {
            if (codeOf(error) === 'identity.mfa_not_enabled') router.refresh();
            throw codeOf(error) === 'identity.reauth_failed'
              ? new FormMessageError('security.mfa.change.refused')
              : error;
          }
        }}
        onSuccess={(change) => {
          form.reset({ reauth: EMPTY_PROOF });
          onStarted(change);
        }}
      >
        <ReauthField kind="password" />
        {proof === 'app' ? (
          <TextField
            key="app"
            name="reauth.totp_code"
            autoComplete="one-time-code"
            inputMode="numeric"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('oldCodeHint')}
            required
          />
        ) : (
          <TextField
            key="recovery"
            name="reauth.recovery_code"
            autoComplete="off"
            inputMode="text"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('recoveryCodeHint')}
            required
          />
        )}
        <p>
          <button
            type="button"
            className={cn(buttonVariants({ variant: 'link' }), 'px-0 text-left')}
            onClick={() => {
              switched.current = true;
              form.clearErrors();
              form.resetField(field, { defaultValue: '' });
              onProof(proof === 'app' ? 'recovery' : 'app');
            }}
          >
            {proof === 'app' ? t('useRecovery') : t('useApp')}
          </button>
        </p>
        <SubmitButton>{t('start')}</SubmitButton>
        <p className="mt-4">
          <button
            type="button"
            className={buttonVariants({ variant: 'outline' })}
            onClick={onCancel}
          >
            {t('cancel')}
          </button>
        </p>
      </ApiForm>
    </>
  );
}

/**
 * Değişikliğin kalan süresi (ms). Go'nun yanıt saatiyle hesaplanır, cihazın saati yanlış olabilir; başlık yoksa cihazın
 * saati. Artı çıkmıyorsa saat güvenilmezdir: sayaç kurulmaz, süreyi Go'nun 409'u söyler.
 */
function lifetimeOf(expiresAt: string, serverDate: string | null): number | undefined {
  const now = serverDate ? Date.parse(serverDate) : Date.now();
  const left = Date.parse(expiresAt) - now;
  return left > 0 ? left : undefined;
}

function ConfirmChange({
  change,
  onCodes,
  onRestart,
  onCancel,
}: {
  change: Change;
  onCodes: (codes: string[]) => void;
  onRestart: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('security.mfa.change');
  const format = useFormatter();
  const router = useRouter();
  // Süre istek yoldayken dolarsa sonucu Go'nun yanıtı belirler: onaylandıysa yeni kodlar gösterilmeli.
  const sending = useRef(false);
  const expired = useRef(false);
  const expire = useEffectEvent(() => {
    expired.current = true;
    if (!sending.current) onRestart();
  });
  const { lifetime } = change;
  useEffect(() => {
    if (lifetime === undefined) return;
    const timer = setTimeout(() => expire(), lifetime);
    return () => clearTimeout(timer);
  }, [lifetime]);

  return (
    <AuthenticatorStep
      id="mfa-change-confirm"
      titleId="mfa-change-title"
      secret={change.secret}
      texts={{
        title: t('secretTitle'),
        intro: t('secretIntro'),
        code: t('newCode'),
        submit: t('confirm'),
        cancel: t('cancel'),
      }}
      confirm={async (data) => {
        sending.current = true;
        try {
          return okData(await confirmTotpChange(data));
        } catch (error) {
          if (codeOf(error) === 'identity.mfa_not_enabled') router.refresh();
          if (codeOf(error) === 'identity.mfa_not_enrolled' || expired.current) onRestart();
          throw error;
        } finally {
          sending.current = false;
        }
      }}
      onCodes={onCodes}
      onCancel={onCancel}
    >
      <p>
        <strong>{t('oldStays')}</strong>
      </p>
      <p>
        {t.rich('expires', {
          time: () => (
            <time dateTime={change.expiresAt}>
              {format.dateTime(new Date(change.expiresAt), { timeStyle: 'short' })}
            </time>
          ),
        })}
      </p>
    </AuthenticatorStep>
  );
}
