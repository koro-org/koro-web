'use client';

import { useTranslations } from 'next-intl';

import { BolumHatasi } from '@/features/me/components/bolum-hatasi';

/** Konuşma yüklenemedi (koro-design B20 `durum=hata`); kutu düzende kalır. */
export default function MessagesError({ reset }: { reset: () => void }) {
  const t = useTranslations('messages');
  return (
    <BolumHatasi
      reset={reset}
      title={t('detail.error')}
      heading={t('detail.heading')}
      main={false}
    />
  );
}
