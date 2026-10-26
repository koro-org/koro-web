import { useTranslations } from 'next-intl';

import type { EventDTO } from '@/lib/api/generated/model';

/** Etkinlik durumunun adı (yönetim görünümü; taslak dahil). */
export function EventStatusName({ status }: { status: EventDTO['status'] }) {
  const t = useTranslations('eventsManage.statuses');
  return <>{t(status)}</>;
}
