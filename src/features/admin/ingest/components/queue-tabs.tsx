import { getTranslations } from 'next-intl/server';

import { LinkTabs } from '@/components/ui/link-tabs';
import { ADMIN_PATHS } from '@/lib/routes';

import { QUEUE_STATUSES, type QueueStatus, queueTabHref } from '../list';

/**
 * Onay kuyruğunun sekmeleri (07 §4.6): "Onay bekleyen 9 · Yayında · Gizli · Kulübe aktarıldı · Reddedildi · Kulüpler".
 * Sayaç yalnız onay bekleyende (özetin `pending_review`'ı; özet yoksa sayaç yok). Kaynak süzgeci sekmeler arasında
 * korunur; Kulüpler ayrı rota (`toplama/kulupler`).
 */
export async function QueueTabs({
  value,
  pending,
  sourceId,
}: {
  value: QueueStatus | 'clubs';
  pending?: number;
  sourceId?: string;
}) {
  const t = await getTranslations('admin.ingest');
  const href = (status: QueueStatus) => {
    const { pathname, query } = queueTabHref(status, sourceId);
    const search = new URLSearchParams(query).toString();
    return search ? `${pathname}?${search}` : pathname;
  };
  return (
    <LinkTabs
      className="mb-0 max-sm:[&>ul]:flex-wrap"
      label={t('queue.tabs')}
      value={value}
      items={[
        ...QUEUE_STATUSES.map((status) => ({
          value: status,
          href: href(status),
          label: t(`statuses.${status}`),
          ...(status === 'pending_review' && pending !== undefined ? { count: pending } : {}),
        })),
        { value: 'clubs', href: ADMIN_PATHS.importedClubs, label: t('queue.clubsTab') },
      ]}
    />
  );
}
