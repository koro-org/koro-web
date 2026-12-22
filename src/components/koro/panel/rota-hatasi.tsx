'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { PanelPageName } from '@/components/shell/panel-section';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

import { PanelBaslik, PanelSayfa, YalinKart } from './panel-p2';
import { HataKutusu } from './sayfa';

/**
 * Panel rotasının hata hâli (`durum=hata`; rota klasörünün `error.tsx`'i, WEB-114; panellerin genel hata sınırı,
 * WEB-193): sayfa başlığı yerinde (sekme sayfasında bölümün adı ve sekme şeridi, WEB-166), altında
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
  /** Sayfanın adı; verilmezse menüdeki adı, menüde olmayan adreste genel hata başlığı. */
  baslik?: string;
  genis?: boolean;
}) {
  const t = useTranslations('company.insights.hata');
  const tPages = useTranslations('errorPages');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <main id="main">
      <PanelSayfa genis={genis}>
        <PanelPageName>
          {(name) => <PanelBaslik focus>{baslik ?? name ?? tPages('error.title')}</PanelBaslik>}
        </PanelPageName>
        <YalinKart>
          <HataKutusu
            title={t('baslik')}
            body={
              <>
                {t('metin')}
                {error.digest ? (
                  <span className="block wrap-anywhere">{t('istek', { id: error.digest })}</span>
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
