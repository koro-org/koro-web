'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { noticeVariants } from '@/components/ui/notice';
import { useRouter } from '@/i18n/navigation';

/**
 * 412 sonrası "sayfa güncellendi" bildirimi (`useEtagVersion().stale`): kayıt, sen düzenlerken başkası tarafından
 * değiştirildi. "Güncel hâlini yükle" sunucu verisini yeniden ister (`router.refresh()`); yeni ETag gelince form güncel
 * veriyle yeniden kurulur. Girilen değerler kendiliğinden ezilmez: kullanıcı önce not alabilir.
 */
export function StaleNotice({ stale }: { stale: boolean }) {
  const t = useTranslations('forms.stale');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (!stale) return null;
  return (
    <div
      role="alert"
      className={noticeVariants({ variant: 'warning', className: 'mb-4 flex flex-col gap-3' })}
    >
      <p>{t('body')}</p>
      <button
        type="button"
        className={buttonVariants({ variant: 'outline', className: 'self-start' })}
        aria-disabled={pending || undefined}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? t('reloading') : t('reload')}
      </button>
    </div>
  );
}
