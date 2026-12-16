'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Ayarlar yüklenemedi (koro-design B23–B27 `durum=hata`). */
export default function SettingsError({ reset }: { reset: () => void }) {
  const t = useTranslations('settings');
  return <BolumHatasi reset={reset} title={t('page.error')} heading={t('title')} />;
}
