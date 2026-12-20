import { useFormatter, useTranslations } from 'next-intl';

import { Notice } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';

import type { DoorAccess, DoorState } from '../door';

/**
 * Kapalı kapı (WEB-176, K10): kod formu yerine neden kapalı olduğu ve kimin açabileceği. Giriş kontrolü kapalıysa
 * yöneticiye etkinlik bilgilerine giden bağlantı, okutma görevlisine düzenleyen kulübün adı verilir. Kesinleşmiş
 * yoklamada kesinleşme anı yazılır (WEB-184, `attendance_finalized_at`).
 */
export function DoorClosed({
  state,
  access,
  finalizedAt,
  orgName,
  detailsHref,
}: {
  state: Exclude<DoorState, 'open'>;
  access: DoorAccess;
  finalizedAt?: string;
  orgName: string;
  detailsHref: string;
}) {
  const t = useTranslations('checkin.closed');
  const format = useFormatter();
  const title =
    state === 'finalized' && finalizedAt
      ? t('finalizedAt', {
          date: format.dateTime(new Date(finalizedAt), { dateStyle: 'long', timeStyle: 'short' }),
        })
      : t(state);
  return (
    <Notice role="status" variant="warning" className="mb-4 text-base">
      <p className="m-0 font-semibold">{title}</p>
      {state === 'off' ? (
        access === 'scanner' ? (
          <p className="m-0 mt-1">{t('offScanner', { org: orgName })}</p>
        ) : (
          <p className="m-0 mt-1">
            {t('offManager')} <Link href={detailsHref}>{t('edit')}</Link>
          </p>
        )
      ) : null}
    </Notice>
  );
}
