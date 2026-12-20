import { useTranslations } from 'next-intl';

import { Notice } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';

import type { DoorAccess, DoorState } from '../door';

/**
 * Kapalı kapı (WEB-176, K10): kod formu yerine neden kapalı olduğu ve kimin açabileceği. Giriş kontrolü kapalıysa
 * yöneticiye etkinlik bilgilerine giden bağlantı, okutma görevlisine düzenleyen kulübün adı verilir.
 */
export function DoorClosed({
  state,
  access,
  orgName,
  detailsHref,
}: {
  state: Exclude<DoorState, 'open'>;
  access: DoorAccess;
  orgName: string;
  detailsHref: string;
}) {
  const t = useTranslations('checkin.closed');
  return (
    <Notice role="status" variant="warning" className="mb-4 text-base">
      <p className="m-0 font-semibold">{t(state)}</p>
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
