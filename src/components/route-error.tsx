'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

/**
 * Oturumlu alanların ortak hata sınırı (WEB-005; `(app)` ve `(org)` `error.tsx`'i): sunucu okuması (Go 5xx, ağ) ya da
 * çizim hatası. Ayrıntı gösterilmez ve loglanmaz (kişisel veri içerebilir; Go tarafı istek kimliğiyle kaydeder).
 * "Tekrar dene" sunucu verisini yeniden ister (`router.refresh`) ve sınırı sıfırlar. Oturum düşmüşse (401) sayfalar
 * zaten girişe yönlenir.
 */
export function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('appShell.error');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <main id="main">
      <h1 tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h1>
      <p>{t('body')}</p>
      <button
        type="button"
        className={buttonVariants()}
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
    </main>
  );
}
