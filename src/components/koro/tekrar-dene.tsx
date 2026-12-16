'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

/**
 * Bölüm hatasının "Tekrar dene" düğmesi (koro-design S1 `koro-bos--hata`): sunucu verisini yeniden çizer
 * (`router.refresh()`); beklerken meşgul (`aria-disabled`), dönen gösterge yok.
 */
export function TekrarDene() {
  const t = useTranslations('errorPages');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) startTransition(() => router.refresh());
      }}
      className={buttonVariants({ size: 'sm' })}
    >
      {t('retry')}
    </button>
  );
}
