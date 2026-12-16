'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Gönderiler yüklenemedi (koro-design B10 `durum=hata`); başlık ve bölümler düzende kalır. */
export default function FeedError({ reset }: { reset: () => void }) {
  const t = useTranslations('feed');
  return <BolumHatasi reset={reset} title={t('error')} main={false} />;
}
