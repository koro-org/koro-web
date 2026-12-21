'use client';

import { useTranslations } from 'next-intl';

import { PanelRotaHatasi } from '@/components/koro/panel/rota-hatasi';

/** İzleme kaydı ayrıntısının hata hâli (WEB-187): başlık yerinde, "Yüklenemedi." + Tekrar dene. */
export default function HataSiniri(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('company.pipeline');
  return <PanelRotaHatasi {...props} baslik={t('itemTitle')} genis />;
}
