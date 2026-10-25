'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { TextField } from '@/components/forms/fields';
import { filled } from '@/lib/forms/schema';

/**
 * Yeniden kimlik doğrulama kanıtı (03 §6.2, 04 §1.11): gövdede `reauth` nesnesi — MFA'sız hesapta
 * `{ password }`, MFA'lı hesapta `{ totp_code }` (kurtarma kodu kabul edilmez). Hangi kanıtın isteneceğini
 * `getMe().mfa_enabled` gösterir (yalnız gösterim; Go kanıtı her istekte kendisi doğrular). Go farklı kanıt
 * beklerse 403 `identity.reauth_required` döner ve sayfa yenilenir (`useStepUpGuard`); yanlış kanıt 403
 * `identity.reauth_failed`. Kanıt yalnız o isteğin gövdesindedir: saklanmaz, önbelleğe girmez.
 */
export type ReauthKind = 'password' | 'totp';

export function reauthKind(mfaEnabled: boolean): ReauthKind {
  return mfaEnabled ? 'totp' : 'password';
}

/** Orval'ın ürettiği `…Body.shape.reauth` (bütün R uçlarında aynı biçim). */
type ReauthContract = z.ZodOptional<
  z.ZodObject<{ password: z.ZodOptional<z.ZodString>; totp_code: z.ZodOptional<z.ZodString> }>
>;

const unused = z.string().transform(() => undefined);

/**
 * Formun `reauth` alanının şeması, ucun kendi sözleşme şemasından: istenen kanıt zorunlu (boş gönderilmez),
 * öteki gövdeye girmez (`none`: hiçbiri; ör. MFA'sız hesapta parola değişikliği). Form değeri `EMPTY_REAUTH`.
 */
export function reauthSchema(contract: ReauthContract, kind: ReauthKind | 'none') {
  const { password, totp_code } = contract.unwrap().shape;
  return z.object({
    password: kind === 'password' ? filled(password.unwrap()) : unused,
    totp_code: kind === 'totp' ? filled(totp_code.unwrap()) : unused,
  });
}

export const EMPTY_REAUTH = { password: '', totp_code: '' };

/** `ApiForm` `labels` girdisi: görünen kanıt alanının adı. */
export function useReauthLabels(kind: ReauthKind): Record<string, string> {
  const t = useTranslations('security.reauth');
  return kind === 'totp'
    ? { 'reauth.totp_code': t('totpCode') }
    : { 'reauth.password': t('password') };
}

/** Kanıt alanı (`ApiForm` içinde): parola ya da kimlik doğrulama uygulamasındaki kod. */
export function ReauthField({ kind }: { kind: ReauthKind }) {
  const t = useTranslations('security.reauth');
  return kind === 'totp' ? (
    <TextField
      name="reauth.totp_code"
      autoComplete="one-time-code"
      inputMode="numeric"
      spellCheck={false}
      autoCapitalize="off"
      hint={t('totpHint')}
      required
    />
  ) : (
    <TextField
      name="reauth.password"
      type="password"
      autoComplete="current-password"
      hint={t('passwordHint')}
      required
    />
  );
}
