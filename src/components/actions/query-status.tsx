'use client';

import { useTranslations } from 'next-intl';

import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * Tarayıcı sorgusunun (TanStack Query) yükleniyor/hata durumu: yüklenirken `role="status"`, hatada Go'nun sorun
 * kodunun çevirisi + "Tekrar dene". Veri geldiyse hiçbir şey çizmez (çağıran içeriği çizer).
 */
export function QueryStatus({
  query,
  loading,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  loading: string;
}) {
  const t = useTranslations('appShell.actions');
  const { tk, has, audience } = useKeyTranslator();
  if (query.isError) {
    return (
      <div role="alert">
        <p>{tk(problemMessageKey(query.error, has, audience))}</p>
        <button type="button" onClick={() => void query.refetch()}>
          {t('retry')}
        </button>
      </div>
    );
  }
  if (query.isPending) return <p role="status">{loading}</p>;
  return null;
}
