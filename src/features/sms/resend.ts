'use client';

import { useRef, useState } from 'react';

import { ApiError, retryAfterSeconds } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useCooldown } from '@/lib/forms/cooldown';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * SMS kodu gönderiminin istemci kuralları (BE-172, WEB-063, WEB-067). Sınırların sahibi Go'dur (numara/hesap/IP başına
 * saatte 5/5/30 SMS, giriş denemesi başına 3 kod; aşılınca 429). İstemci yalnız gereksiz isteği ve SMS maliyetini önler:
 *
 * - her gönderimden sonra yeniden gönderme `RESEND_SECONDS` kapalıdır (geri sayım düğmenin açıklamasında);
 * - 429'da Go'nun `Retry-After`'ı (BE-178) kadar bekletir: düğme kapalı, kalan süre "X dk Y sn" ya da "X sa Y dk" (`sms.rateLimited`);
 *   başlık yoksa beklemek işe yaramaz (giriş denemesinin kod sınırı, kilitli hesap): bekleme gösterilmez, `noWait`
 *   verildiyse düğme kalkar ve o metin çıkar (girişte "girişi baştan başlatın"), yoksa Go kodunun metni;
 * - en çok `max` gönderim (girişte `LOGIN_MAX_SENDS`, Go'nun challenge sınırı) sonra düğme kalkar.
 *
 * Kod ve numara hiçbir yerde saklanmaz: yalnız formun belleğinde ve istek gövdesinde (adres, tarayıcı deposu, log,
 * TanStack önbelleği yok: uçlar Orval'ın ham fonksiyonlarıyla çağrılır, `features/security/secrets.test.ts`).
 */
export const RESEND_SECONDS = 30;
export const LOGIN_MAX_SENDS = 3;
export const RATE_LIMITED_KEY = 'sms.rateLimited';

/**
 * Form gönderiminde (`ApiForm`) SMS isteğinin 429'u: bekleme süresi varsa SMS iletisi + süre (`ApiForm` düğmeyi o kadar
 * kilitler); yoksa Go'nun hatası olduğu gibi (kod metni, ör. kilitli hesap). Öteki hatalar olduğu gibi.
 */
export function smsSendError(error: unknown): unknown {
  const wait = retryAfterSeconds(error);
  return wait ? new FormMessageError(RATE_LIMITED_KEY, { retryAfter: wait }) : error;
}

export type SmsResend<T> = {
  /** Gönderir; engelliyse (istek sürüyor, geri sayım, sınır) ya da hata olursa `undefined`. */
  run: () => Promise<T | undefined>;
  /** Gönderim başka yoldan (ilk form) yapıldı: sayaç ve geri sayım başlar. */
  markSent: () => void;
  /** Geri sayımı başlatır (ör. form gönderimi 429 aldı). */
  wait: (seconds: number) => void;
  left: number;
  pending: boolean;
  sends: number;
  exhausted: boolean;
  errorKey?: string;
};

export function useSmsResend<T>({
  send,
  max,
  noWait,
}: {
  send: () => Promise<T>;
  max?: number;
  /** Bekleme süresiz 429'da gösterilecek metin; verilirse düğme de kalkar (yeniden denemek işe yaramaz). */
  noWait?: string;
}): SmsResend<T> {
  const { has, audience } = useKeyTranslator();
  const cooldown = useCooldown();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [sends, setSends] = useState(0);
  const [errorKey, setErrorKey] = useState<string>();
  const [stopped, setStopped] = useState(false);
  const exhausted = stopped || (max !== undefined && sends >= max);

  const sent = () => {
    setSends((n) => n + 1);
    cooldown.start(RESEND_SECONDS);
  };

  return {
    async run() {
      if (inFlight.current || cooldown.left > 0 || exhausted) return undefined;
      inFlight.current = true;
      setPending(true);
      setErrorKey(undefined);
      try {
        const value = await send();
        sent();
        return value;
      } catch (error) {
        const wait = retryAfterSeconds(error);
        if (wait) {
          cooldown.start(wait);
          setErrorKey(RATE_LIMITED_KEY);
        } else if (noWait && error instanceof ApiError && error.status === 429) {
          setStopped(true);
          setErrorKey(noWait);
        } else {
          setErrorKey(problemMessageKey(error, has, audience));
        }
        return undefined;
      } finally {
        inFlight.current = false;
        setPending(false);
      }
    },
    markSent: sent,
    wait: cooldown.start,
    left: cooldown.left,
    pending,
    sends,
    exhausted,
    errorKey,
  };
}
