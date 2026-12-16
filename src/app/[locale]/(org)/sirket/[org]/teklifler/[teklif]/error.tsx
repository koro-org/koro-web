'use client';

import { useTranslations } from 'next-intl';

import { PanelRotaHatasi } from '@/components/koro/panel/rota-hatasi';

/** Hata hâli (WEB-114, prototip `durum=hata`): başlık yerinde, "Yüklenemedi." + Tekrar dene. */
export default function HataSiniri(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('purchases.offering');
  return <PanelRotaHatasi {...props} baslik={t('notFound.heading')} genis />;
}
