'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

import { PanelBaslik, PanelSayfa, YalinKart } from './panel-p2';
import { HataKutusu } from './sayfa';

/**
 * Panel rotasının hata hâli (`durum=hata`; rota klasörünün `error.tsx`'i, WEB-114): sayfa başlığı yerinde, altında
 * "Yüklenemedi." kartı (`PanelHata` metinleri), istek kimliği (Next'in sunucu özeti `digest`; kişisel veri taşımaz) ve
 * "Tekrar dene" (sunucu verisini yeniden ister ve sınırı sıfırlar). Ayrıntı gösterilmez, loglanmaz.
 */
export function PanelRotaHatasi({
  error,
  reset,
  baslik,
  genis = false,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  baslik: string;
  genis?: boolean;
}) {
  const t = useTranslations('company.insights.hata');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <main id="main">
      <PanelSayfa genis={genis}>
        <PanelBaslik>
          <span ref={focusOnMount} tabIndex={-1} className="outline-none">
            {baslik}
          </span>
        </PanelBaslik>
        <YalinKart>
          <HataKutusu
            title={t('baslik')}
            body={
              <>
                {t('metin')}
                {error.digest ? (
                  <span className="block break-all">{t('istek', { id: error.digest })}</span>
                ) : null}
              </>
            }
            action={
              <button
                type="button"
                className={buttonVariants({ variant: 'secondary' })}
                aria-disabled={pending || undefined}
                onClick={() =>
                  startTransition(() => {
                    router.refresh();
                    reset();
                  })
                }
              >
                {t('tekrar')}
              </button>
            }
          />
        </YalinKart>
      </PanelSayfa>
    </main>
  );
}
