'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ReasonAction } from '@/components/actions/reason-action';
import { LoadMore } from '@/components/load-more';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { useRouter } from '@/i18n/navigation';
import { listCheckins, voidCheckin } from '@/lib/api/generated/endpoints/events/events';
import type { CheckinList } from '@/lib/api/generated/model';
import { VoidCheckinBody } from '@/lib/api/generated/zod/events/events.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Son okutmalar (`listCheckins`, en yeni önce; katılımcı ad + soyadı baş harfi; WEB-010). Yönetici (etkinlik yöneticisi
 * görevli ya da düzenleyici yöneticisi) bir girişi gerekçeyle geçersiz kılar (`voidCheckin`); kayıt yeniden "onaylı"
 * olur. Yoklama kapandıktan sonra geçersiz kılma yoktur (Go 409). Devam sayfaları istemcide, imleç URL'de değil.
 */
export function CheckinListView({ eventId, first }: { eventId: string; first: CheckinList }) {
  const t = useTranslations('checkin.list');
  const format = useFormatter();
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const pages = useCursorPages(first, (cursor) =>
    listCheckins(eventId, { limit: ORG_PAGE_SIZE, cursor, sort: '-scanned_at' }),
  );
  return (
    <section aria-labelledby="checkin-list-title">
      <h2 id="checkin-list-title">{t('title')}</h2>
      {pages.items.length === 0 ? <p>{t('empty')}</p> : null}
      <ul>
        {pages.items.map((c) => (
          <li key={c.checkin_id}>
            <p>
              {c.attendee_display} · {t(`methods.${c.method}`)} ·{' '}
              <time dateTime={c.scanned_at}>
                {format.dateTime(new Date(c.scanned_at), { timeStyle: 'short' })}
              </time>
              {c.voided ? ` · ${t('voided')}` : null}
            </p>
            {!c.voided ? (
              <ReasonAction
                id={`checkin-void-${c.checkin_id}`}
                label={t('void', { name: c.attendee_display })}
                field="void_reason"
                reasonLabel={t('voidReason')}
                hint={t('voidHint')}
                schema={VoidCheckinBody.shape.void_reason}
                run={async (reason) => {
                  const body = { void_reason: reason };
                  return okData(
                    await voidCheckin(eventId, c.checkin_id, body, {
                      headers: idempotency.headers({ ...body, checkin: c.checkin_id }),
                    }),
                  );
                }}
                onDone={() => router.refresh()}
              />
            ) : null}
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </section>
  );
}
