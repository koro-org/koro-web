'use client';

import { useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * SMS kodu gönderiminin istemci kuralları (BE-172, WEB-063). Sınırların sahibi Go'dur (numara/hesap/IP başına saatte
 * 5/5/30 SMS, giriş denemesi başına 3 kod; aşılınca 429). İstemci yalnız gereksiz isteği ve SMS maliyetini önler:
 *
 * - her gönderimden sonra yeniden gönderme `RESEND_SECONDS` kapalıdır (geri sayım düğmenin açıklamasında);
 * - 429'da `LIMITED_SECONDS` bekletir ve anlamlı ileti gösterir (`sms.rateLimited`; Go'nun servis sınırı
 *   `Retry-After` vermez, süre istemcinin tahminidir, karar yine Go'nun);
 * - en çok `max` gönderim (girişte `LOGIN_MAX_SENDS`, Go'nun challenge sınırı) sonra düğme kalkar.
 *
 * Kod ve numara hiçbir yerde saklanmaz: yalnız formun belleğinde ve istek gövdesinde (adres, tarayıcı deposu, log,
 * TanStack önbelleği yok: uçlar Orval'ın ham fonksiyonlarıyla çağrılır, `features/security/secrets.test.ts`).
 */
export const RESEND_SECONDS = 30;
export const LIMITED_SECONDS = 60;
export const LOGIN_MAX_SENDS = 3;
export const RATE_LIMITED_KEY = 'sms.rateLimited';

const isRateLimited = (error: unknown) => error instanceof ApiError && error.status === 429;

/** Form gönderiminde (`ApiForm`) SMS isteğinin 429'u → bekleme iletisi; öteki hatalar olduğu gibi. */
export function smsSendError(error: unknown): unknown {
  return isRateLimited(error) ? new FormMessageError(RATE_LIMITED_KEY) : error;
}

/** Saniye cinsinden geri sayım; `start(n)` yeniden başlatır. Saat yalnız olay ve zamanlayıcıda okunur. */
export function useCooldown() {
  const [until, setUntil] = useState<number>();
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (until === undefined) return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) setUntil(undefined);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return {
    left,
    start(seconds: number) {
      setLeft(seconds);
      setUntil(Date.now() + seconds * 1000);
    },
  };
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
}: {
  send: () => Promise<T>;
  max?: number;
}): SmsResend<T> {
  const { has, audience } = useKeyTranslator();
  const cooldown = useCooldown();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [sends, setSends] = useState(0);
  const [errorKey, setErrorKey] = useState<string>();
  const exhausted = max !== undefined && sends >= max;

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
        if (isRateLimited(error)) {
          cooldown.start(LIMITED_SECONDS);
          setErrorKey(RATE_LIMITED_KEY);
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
