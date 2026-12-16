'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

/**
 * Biletler ve bilet sayfasının hata hâli (koro-design B17/B18 `durum=hata`, WEB-110): sayfa başlığı yerinde, altında
 * bölüm hatası ("Yüklenemedi." / "Bilet yüklenemedi.") ve "Tekrar dene" (sunucu verisini yeniden ister, sınırı
 * sıfırlar). Ayrıntı gösterilmez ve loglanmaz.
 */
export function TicketsError({ page, reset }: { page: 'list' | 'ticket'; reset: () => void }) {
  const t = useTranslations('tickets');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <main id="main">
      <h1 className={page === 'ticket' ? 'sr-only' : undefined}>
        {page === 'ticket' ? t('detail.title') : t('title')}
      </h1>
      <BosDurum
        kind="error"
        title={page === 'ticket' ? t('detail.error') : t('error')}
        description={page === 'ticket' ? t('detail.errorBody') : undefined}
        action={
          <button
            type="button"
            className={buttonVariants({ size: 'sm' })}
            aria-disabled={pending || undefined}
            onClick={() =>
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
          >
            {t('retry')}
          </button>
        }
      />
    </main>
  );
}
