'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { useRouter } from '@/i18n/navigation';

/**
 * Öğrenci alanının ortak hata sınırı (WEB-005): sunucu okuması (Go 5xx, ağ) ya da çizim hatası. Ayrıntı
 * gösterilmez ve loglanmaz (kişisel veri içerebilir; Go tarafı istek kimliğiyle kaydeder). "Tekrar dene" sunucu
 * verisini yeniden ister (`router.refresh`) ve sınırı sıfırlar. Oturum düşmüşse (401) sayfalar zaten girişe yönlenir.
 */
export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
