'use client';

import { CircleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

/**
 * Bölüm hatası (prototip `hataKutusu`, `p2-hata`; 04 §4 ortak hâller): bölüm yerinde kalır, "Yüklenemedi." + kısa
 * metin + Go'nun istek kimliği (varsa) + "Tekrar dene" (sunucu verisini yeniden ister). `role="alert"`.
 */
export function PanelHata({ istekKimligi }: { istekKimligi?: string }) {
  const t = useTranslations('company.insights.hata');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 text-foreground">
      <CircleAlertIcon aria-hidden="true" className="size-6 shrink-0 text-destructive" />
      <div className="flex min-w-64 flex-[1_1_16em] flex-col gap-0.5">
        <p className="m-0 panel-baslik-2">{t('baslik')}</p>
        <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('metin')}</p>
        {istekKimligi ? (
          <p className="m-0 panel-govde-kucuk wrap-anywhere text-muted-foreground">
            {t('istek', { id: istekKimligi })}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        className={buttonVariants({ variant: 'secondary' })}
        aria-disabled={pending || undefined}
        onClick={() => startTransition(() => router.refresh())}
      >
        {t('tekrar')}
      </button>
    </div>
  );
}
