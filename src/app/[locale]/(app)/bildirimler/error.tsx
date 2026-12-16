'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Bildirimler yüklenemedi (koro-design B19 `durum=hata`). */
export default function NotificationsError({ reset }: { reset: () => void }) {
  const t = useTranslations('notifications');
  return <BolumHatasi reset={reset} title={t('page.error')} heading={t('title')} />;
}
