import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { Link } from '@/i18n/navigation';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

/** Hedefli gönderinin dağıtımına bağlantı (`PostManageDTO.dispatch_id`, BE-127); dağıtım yoksa hiçbir şey. */
export async function DispatchLink({
  orgId,
  kind,
  dispatchId,
}: {
  orgId: string;
  kind: PanelKind;
  dispatchId?: string;
}) {
  if (!dispatchId) return null;
  const t = await getTranslations('postsManage');
  return (
    <LinkRow>
      <Link href={orgPanelPaths(kind, orgId).dispatch(dispatchId)}>{t('dispatchLink')}</Link>
    </LinkRow>
  );
}
