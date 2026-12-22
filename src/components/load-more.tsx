'use client';

import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { paginationClassName } from '@/components/ui/pagination';
import { useKeyTranslator } from '@/lib/forms/key-translator';

/** `useCursorPages` için "daha fazla göster" düğmesi + hata iletisi (sayfalama çubuğunda, WEB-048). */
export function LoadMore({
  pages,
}: {
  pages: { hasMore: boolean; loading: boolean; errorKey?: string; loadMore: () => Promise<void> };
}) {
  const t = useTranslations('forms');
  const { tk } = useKeyTranslator();
  if (!pages.hasMore && !pages.errorKey) return null;
  return (
    <p className={paginationClassName}>
      {pages.hasMore ? (
        <button
          type="button"
          className={buttonVariants({ variant: 'secondary' })}
          onClick={() => void pages.loadMore()}
          aria-disabled={pages.loading || undefined}
        >
          {pages.loading ? t('loading') : t('loadMore')}
        </button>
      ) : null}
      {pages.errorKey ? (
        <span role="alert" className="text-sm font-medium text-destructive">
          {tk(pages.errorKey)}
        </span>
      ) : null}
    </p>
  );
}
