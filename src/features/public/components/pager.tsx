import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';

import { CURSOR_PARAM } from '../paths';

/** Cursor sayfalama: yalnız "sonraki sayfa" (Go'nun opak imleci; geri dönüş tarayıcı geçmişiyle). */
export async function Pager({ path, nextCursor }: { path: string; nextCursor?: string }) {
  if (!nextCursor) return null;
  const t = await getTranslations('public');
  return (
    <nav aria-label={t('pagination')}>
      <Link href={{ pathname: path, query: { [CURSOR_PARAM]: nextCursor } }} rel="next">
        {t('nextPage')}
      </Link>
    </nav>
  );
}
