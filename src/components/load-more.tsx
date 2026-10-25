'use client';

import { useTranslations } from 'next-intl';

import { useKeyTranslator } from '@/lib/forms/use-api-form';

/** `useCursorPages` için "daha fazla göster" düğmesi + hata iletisi (stilsiz). */
export function LoadMore({
  pages,
}: {
  pages: { hasMore: boolean; loading: boolean; errorKey?: string; loadMore: () => Promise<void> };
}) {
  const t = useTranslations('forms');
  const { tk } = useKeyTranslator();
  if (!pages.hasMore && !pages.errorKey) return null;
  return (
    <p>
      {pages.hasMore ? (
        <button
          type="button"
          onClick={() => void pages.loadMore()}
          aria-disabled={pages.loading || undefined}
        >
          {pages.loading ? t('loading') : t('loadMore')}
        </button>
      ) : null}
      {pages.errorKey ? <span role="alert">{tk(pages.errorKey)}</span> : null}
    </p>
  );
}
