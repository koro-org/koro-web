'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ReasonAction } from '@/components/actions/reason-action';
import { LoadMore } from '@/components/load-more';
import { Badge } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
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
 * olur. Yoklama kapandıktan sonra geçersiz kılma yoktur (Go 409). Düzenleyen askıdayken ad boş
 * gelir (BE-251): "Ad gizli" yazılır, Go'nun o sürede reddettiği geçersiz kılma gösterilmez. Devam sayfaları
 * istemcide, imleç URL'de değil. `canVoid` (WEB-176, K10): yalnız okutma yetkisi olan görevliye ve yoklama kapandıktan
 * sonra geçersiz kılma düğmesi çizilmez (ipucu; `doorView`, karar Go'nun).
 */
export function CheckinListView({
  eventId,
  first,
  canVoid,
}: {
  eventId: string;
  first: CheckinList;
  canVoid: boolean;
}) {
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
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((c) => (
          <CardListItem key={c.checkin_id}>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={c.attendee_display ? 'font-medium' : 'text-muted-foreground'}>
                {c.attendee_display || t('hiddenName')}
              </span>
              <span className="text-sm text-muted-foreground">{t(`methods.${c.method}`)}</span>
              <time dateTime={c.scanned_at}>
                {format.dateTime(new Date(c.scanned_at), { timeStyle: 'short' })}
              </time>
              {c.voided ? <Badge variant="destructive">{t('voided')}</Badge> : null}
            </p>
            {canVoid && !c.voided && c.attendee_display ? (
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
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
