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

/**
 * Süreyi gösterilecek parçalara böler. Bir saatten kısa süre dakika + saniye: 90 → { hours: 0, minutes: 1, seconds: 30 }.
 * Bir saat ve üstü saat + dakika (BE-181 beklemeleri saatlere çıkar); kalan saniye dakikaya yukarı yuvarlanır, gösterilen
 * süre gerçek beklemeden kısa olmasın: 28799 → { hours: 8, minutes: 0, seconds: 0 }.
 */
export function waitParts(total: number): { hours: number; minutes: number; seconds: number } {
  const whole = Math.max(0, Math.ceil(total));
  if (whole < 3600) return { hours: 0, minutes: Math.floor(whole / 60), seconds: whole % 60 };
  const minutes = Math.ceil(whole / 60);
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60, seconds: 0 };
}

type WaitKey = 'hours' | 'hoursMinutes' | 'minutes' | 'seconds' | 'both';

/** Süre metni (`forms.wait.*`): "8 sa 5 dk" / "8 sa" / "1 dk 30 sn" / "2 dk" / "45 sn". Bütün bekleme metinleri bundan geçer. */
export function formatWait(
  total: number,
  t: (key: WaitKey, values: Record<string, number>) => string,
): string {
  const { hours, minutes, seconds } = waitParts(total);
  if (hours > 0)
    return minutes === 0 ? t('hours', { hours }) : t('hoursMinutes', { hours, minutes });
  if (minutes === 0) return t('seconds', { seconds });
  if (seconds === 0) return t('minutes', { minutes });
  return t('both', { minutes, seconds });
}

/** `formatWait`'in etkin dildeki hâli. */
export function useWaitText(): (total: number) => string {
  const t = useTranslations('forms.wait');
  return (total) => formatWait(total, t);
}
