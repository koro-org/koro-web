import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { Link } from '@/i18n/navigation';
import { DISPATCH_PARAM } from '@/lib/routes';

/**
 * Hedefli gönderinin sayfasında gönderim çekmecesini açan bağlantı (`PostManageDTO.dispatch_id`, BE-127; WEB-196);
 * dağıtım yoksa hiçbir şey.
 */
export async function DispatchLink({
  postHref,
  dispatchId,
}: {
  postHref: string;
  dispatchId?: string;
}) {
  if (!dispatchId) return null;
  const t = await getTranslations('postsManage');
  return (
    <LinkRow>
      <Link
        href={`${postHref}?${DISPATCH_PARAM}=${dispatchId}`}
        scroll={false}
        data-gonderim={dispatchId}
      >
        {t('dispatchLink')}
      </Link>
    </LinkRow>
  );
}
