'use client';

import { useTranslations } from 'next-intl';

import { PanelRotaHatasi } from '@/components/koro/panel/rota-hatasi';

/** Takvimin hata hâli (WEB-186; `HataKutusu` kalıbı): başlık yerinde, "Yüklenemedi." + Tekrar dene. */
export default function HataSiniri(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('company.calendar');
  return <PanelRotaHatasi {...props} baslik={t('title')} genis />;
}
