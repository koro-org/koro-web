'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

/**
 * Bekleme süreleri (WEB-063 geri sayımı, WEB-067 `Retry-After`). Süre Go'nundur (429'un `Retry-After`'ı) ya da
 * istemcinin gereksiz isteği önleyen kendi aralığıdır (SMS yeniden gönderme); karar her durumda Go'nun.
 */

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

/** Süreyi dakika + saniyeye böler: 90 → { minutes: 1, seconds: 30 }. */
export function waitParts(total: number): { minutes: number; seconds: number } {
  const whole = Math.max(0, Math.ceil(total));
  return { minutes: Math.floor(whole / 60), seconds: whole % 60 };
}

/** "1 dk 30 sn" / "45 sn" / "2 dk" biçimleyicisi (`forms.wait.*`). */
export function useWaitText(): (total: number) => string {
  const t = useTranslations('forms.wait');
  return (total) => {
    const { minutes, seconds } = waitParts(total);
    if (minutes === 0) return t('seconds', { seconds });
    if (seconds === 0) return t('minutes', { minutes });
    return t('both', { minutes, seconds });
  };
}
