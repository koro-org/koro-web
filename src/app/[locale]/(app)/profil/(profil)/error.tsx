'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Profil yüklenemedi (koro-design B21 `durum=hata`). */
export default function ProfileError({ reset }: { reset: () => void }) {
  const t = useTranslations('profile');
  return <BolumHatasi reset={reset} title={t('page.error')} heading={t('title')} />;
}
