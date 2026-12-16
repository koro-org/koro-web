'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Gizlilik ayarların yüklenemedi (koro-design B26 `durum=hata`). */
export default function PrivacyError({ reset }: { reset: () => void }) {
  const t = useTranslations('privacy');
  return <BolumHatasi reset={reset} title={t('page.error')} heading={t('settings.title')} />;
}
