import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Link } from '@/i18n/navigation';

import { CURSOR_PARAM } from '../paths';

/**
 * Cursor sayfalama: yalnız "sonraki sayfa" (Go'nun opak imleci; geri dönüş tarayıcı geçmişiyle). `query` sayfanın
 * süzgeçlerini (ör. `?sekme=takip`) sonraki sayfaya taşır; kişisel veri taşımaz.
 */
export async function Pager({
  path,
  nextCursor,
  query = {},
}: {
  path: string;
  nextCursor?: string;
  query?: Record<string, string>;
}) {
  if (!nextCursor) return null;
  const t = await getTranslations('public');
  return (
    <Pagination aria-label={t('pagination')}>
      <Link
        href={{ pathname: path, query: { ...query, [CURSOR_PARAM]: nextCursor } }}
        rel="next"
        className={buttonVariants({ variant: 'secondary' })}
      >
        {t('nextPage')}
      </Link>
    </Pagination>
  );
}
