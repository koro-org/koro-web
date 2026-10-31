'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { ReasonAction } from '@/components/actions/reason-action';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  cancelEvent,
  deleteEventDraft,
  publishEvent,
} from '@/lib/api/generated/endpoints/events/events';
import type { EventDTO } from '@/lib/api/generated/model';
import { CancelEventBody } from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

/**
 * Etkinliğin durum eylemleri (WEB-010; geçerli durum geçişine Go karar verir, 409 `events.invalid_state`):
 * taslak → yayımla (`publishEvent`; kayıtlı etkinlik yayımlanmış form sürümü ister: 422 `events.form_required`) ya da
 * taslağı sil (`deleteEventDraft`, onaylı, liste sayfasına döner); yayımlanmış → iptal (`cancelEvent`, katılımcılara
 * gösterilen gerekçeyle; kayıtlar ve biletler iptal olur).
 */
export function EventStatusActions({
  orgId,
  kind,
  event,
}: {
  orgId: string;
  kind: PanelKind;
  event: Pick<EventDTO, 'event_id' | 'status' | 'title'>;
}) {
  const t = useTranslations('eventsManage.status');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const refresh = () => router.refresh();
  const id = event.event_id;
  if (event.status === 'draft') {
    return (
      <SectionCard aria-labelledby="event-status-title">
        <h2 id="event-status-title">{t('title')}</h2>
        <p>{t('draftNote')}</p>
        <ActionButton
          run={async () =>
            okData(await publishEvent(id, { headers: idempotency.headers({ publish: id }) }))
          }
          confirm={t('publishConfirm')}
          onDone={refresh}
        >
          {t('publish')}
        </ActionButton>{' '}
        <ActionButton
          run={async () => okData(await deleteEventDraft(id))}
          confirm={t('deleteConfirm', { title: event.title })}
          onDone={() => router.replace(orgPanelPaths(kind, orgId).events)}
        >
          {t('delete')}
        </ActionButton>
      </SectionCard>
    );
  }
  if (event.status === 'published') {
    return (
      <SectionCard aria-labelledby="event-status-title">
        <h2 id="event-status-title">{t('title')}</h2>
        <ReasonAction
          id="event-cancel"
          label={t('cancel')}
          field="cancel_reason"
          reasonLabel={t('cancelReason')}
          hint={t('cancelHint')}
          schema={CancelEventBody.shape.cancel_reason}
          run={async (reason) => {
            const body = { cancel_reason: reason };
            return okData(await cancelEvent(id, body, { headers: idempotency.headers(body) }));
          }}
          onDone={refresh}
        />
      </SectionCard>
    );
  }
  return null;
}
