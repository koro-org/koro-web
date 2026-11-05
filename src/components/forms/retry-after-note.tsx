'use client';

import { useTranslations } from 'next-intl';

import { useWaitText } from '@/lib/forms/cooldown';

/**
 * 429 `Retry-After` beklemesinin görünür açıklaması (WEB-067): "1 dk 30 sn sonra tekrar deneyin". Kilitli düğmenin
 * `aria-describedby`'ı bu öğeye bağlanır (canlı bölge değil: saniye saniye okunmaz). Form (`SubmitButton`) ve formsuz
 * eylem (`ActionButton`, `useApiAction` kullanan düğmeler) ortak.
 */
export function RetryAfterNote({ id, left }: { id: string; left: number }) {
  const t = useTranslations('forms');
  const waitText = useWaitText();
  if (left <= 0) return null;
  return (
    <span id={id} className="text-sm text-muted-foreground">
      {t('retryAfter', { wait: waitText(left) })}
    </span>
  );
}
