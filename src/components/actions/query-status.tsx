'use client';

import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { noticeVariants } from '@/components/ui/notice';
import { Spinner } from '@/components/ui/spinner';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/key-translator';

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
      <div
        role="alert"
        className={noticeVariants({ variant: 'destructive', className: 'flex flex-col gap-2' })}
      >
        <p>{tk(problemMessageKey(query.error, has, audience))}</p>
        <button
          type="button"
          className={buttonVariants({ variant: 'outline', className: 'self-start' })}
          onClick={() => void query.refetch()}
        >
          {t('retry')}
        </button>
      </div>
    );
  }
  if (query.isPending) return <Spinner label={loading} />;
  return null;
}
