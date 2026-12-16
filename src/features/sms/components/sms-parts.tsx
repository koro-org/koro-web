'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useId } from 'react';

import { TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { useWaitText } from '@/lib/forms/cooldown';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

/**
 * SMS akışlarının ortak parçaları (WEB-063: giriş ikinci adımı, telefon doğrulama, SMS ile parola sıfırlama). Numara
 * her yerde Go'nun maskeli ipucuyla (`phone_hint` / `number_hint`, ör. `***67`) gösterilir; tam numara API'de yoktur.
 */

/** 6 haneli tek kullanımlık kod (SMS ya da doğrulama uygulaması): `one-time-code` (iOS/Android SMS otomatik doldurması), sayısal klavye. */
export function OneTimeCodeField({ name = 'code', hint }: { name?: string; hint?: ReactNode }) {
  return (
    <TextField
      name={name}
      autoComplete="one-time-code"
      inputMode="numeric"
      spellCheck={false}
      autoCapitalize="off"
      hint={hint}
      required
    />
  );
}

/**
 * "Kod ***67 numarasına gönderildi (son geçerlilik: 14.05)." (Go'nun `SMSCodeSentDTO`'su). `focus`: gönder düğmesi
 * ekrandan kalkıyorsa odak bu iletiye geçer (ekran okuyucu sonucu okur, odak gövdeye düşmez).
 */
export function SmsSentNotice({
  phoneHint,
  expiresAt,
  focus,
}: {
  phoneHint: string;
  expiresAt: string;
  focus?: boolean;
}) {
  const t = useTranslations('sms');
  const format = useFormatter();
  return (
    <p role="status" tabIndex={focus ? -1 : undefined} ref={focus ? focusOnMount : undefined}>
      {t('sent', {
        phone: phoneHint,
        time: format.dateTime(new Date(expiresAt), { timeStyle: 'short' }),
      })}
    </p>
  );
}

/**
 * Yeniden gönderme düğmesi: geri sayım sürerken `aria-disabled` (odak kaybolmasın diye `disabled` değil) ve kalan
 * süre ("1 dk 30 sn"; 429'da Go'nun `Retry-After`'ı) düğmenin açıklamasında; sınır dolunca düğme yerine `exhausted` metni. Hata (429 dahil) `role="alert"`.
 */
export function ResendControl({
  state,
  onResend,
  children,
  exhausted,
  buttonClassName,
}: {
  state: { left: number; pending: boolean; exhausted?: boolean; errorKey?: string };
  onResend: () => void;
  children: ReactNode;
  exhausted?: ReactNode;
  /** Düğme görünümü; varsayılan ikincil (`outline`). Hesap sayfaları metin düğmesi verir (WEB-110). */
  buttonClassName?: string;
}) {
  const t = useTranslations('sms');
  const { tk } = useKeyTranslator();
  const waitText = useWaitText();
  const waitId = useId();
  const waiting = state.left > 0;
  const blocked = waiting || state.pending;
  return (
    <div className="flex flex-col gap-2">
      {state.exhausted ? (
        <p>{exhausted}</p>
      ) : (
        <p>
          <button
            type="button"
            className={
              buttonClassName ??
              // Uzun metin ("Mevcut numaraya yeni kod gönder") 360 px'de taşmasın: düğme satıra sığar, metin sarar.
              cn(buttonVariants({ variant: 'outline' }), 'max-w-full text-center whitespace-normal')
            }
            aria-disabled={blocked || undefined}
            aria-describedby={waiting ? waitId : undefined}
            onClick={() => {
              if (!blocked) onResend();
            }}
          >
            {state.pending ? t('sending') : children}
          </button>
          {waiting ? (
            <span id={waitId} className="ms-2 text-sm text-muted-foreground">
              {t('resendIn', { wait: waitText(state.left) })}
            </span>
          ) : null}
        </p>
      )}
      {state.errorKey ? <FieldError role="alert">{tk(state.errorKey)}</FieldError> : null}
    </div>
  );
}
