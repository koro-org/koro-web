'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { useRouter } from '@/i18n/navigation';
import { finalizeEventAttendance } from '@/lib/api/generated/endpoints/events/events';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Yoklamayı kesinleştir (`finalizeEventAttendance`; WEB-010): etkinlik bittikten sonra bir kez; girişi olmayan onaylı
 * kayıtlar "katılmadı" olur, okutma ve geçersiz kılma durur. Bitmeden ya da ikinci kez: 409. Yapılmazsa sistem bitişten
 * 24 saat sonra kapatır.
 */
export function FinalizeAttendance({ eventId }: { eventId: string }) {
  const t = useTranslations('checkin.finalize');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const [noShow, setNoShow] = useState<number>();
  return (
    <section aria-labelledby="checkin-finalize-title">
      <h2 id="checkin-finalize-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status">{noShow !== undefined ? t('done', { count: noShow }) : null}</p>
      <ActionButton
        run={async () =>
          okData(
            await finalizeEventAttendance(eventId, {
              headers: idempotency.headers({ finalize: eventId }),
            }),
          )
        }
        confirm={t('confirm')}
        onDone={(result) => {
          setNoShow(result.no_show_count);
          router.refresh();
        }}
      >
        {t('submit')}
      </ActionButton>
    </section>
  );
}
