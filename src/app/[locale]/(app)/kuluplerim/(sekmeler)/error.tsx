'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Kulüplerim listesi yüklenemedi (koro-design B22 `durum=hata`); başlık ve sekmeler düzende kalır. */
export default function MyClubsError({ reset }: { reset: () => void }) {
  const t = useTranslations('follows.myClubs');
  return <BolumHatasi reset={reset} title={t('error')} main={false} />;
}
