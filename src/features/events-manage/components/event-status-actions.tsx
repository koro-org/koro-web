'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { ReasonAction } from '@/components/actions/reason-action';
import { buttonVariants } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { Link, useRouter } from '@/i18n/navigation';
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

import type { FormState } from '../form-state';

/**
 * Etkinliğin durum eylemleri (WEB-010; geçerli durum geçişine Go karar verir, 409 `events.invalid_state`):
 * taslak → yayımla (`publishEvent`; kayıtlı etkinlik yayımlanmış form sürümü ister: 422 `events.form_required`) ya da
 * taslağı sil (`deleteEventDraft`, onaylı, liste sayfasına döner); yayımlanmış → iptal (`cancelEvent`, katılımcılara
 * gösterilen gerekçeyle; kayıtlar ve biletler iptal olur).
 *
 * Taslakta sıradaki adım kayıt formuna göre (WEB-177, R-008 E8; `form`): kayıt isteyen etkinlikte yayımlanmış sürüm
 * yoksa "Kayıt formunu hazırla" öne çıkar ve yayımlama düğmesi çizilmez (Go 422 verirdi); sürüm varsa "Etkinliği
 * yayımla" ve hangi sürümün kullanılacağı; okunamadıysa (`unknown`) yayımlama kalır, karar Go'nun. Kayıt istemeyen
 * etkinlikte form adımı hiç anılmaz. Hiçbir şey kendiliğinden yayımlanmaz.
 */
export function EventStatusActions({
  orgId,
  kind,
  event,
  form = { kind: 'unknown' },
}: {
  orgId: string;
  kind: PanelKind;
  event: Pick<EventDTO, 'event_id' | 'status' | 'title' | 'requires_registration'>;
  /** Taslakta kayıt formunun durumu; verilmezse `unknown`. */
  form?: FormState;
}) {
  const t = useTranslations('eventsManage.status');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const refresh = () => router.refresh();
  const id = event.event_id;
  if (event.status === 'draft') {
    const formPath = orgPanelPaths(kind, orgId).event(id).form;
    const needsForm = event.requires_registration && form.kind === 'none';
    return (
      <div>
        <p>{t('draftNote')}</p>
        {needsForm ? (
          <>
            <p>{t('formRequired')}</p>
            <Link className={buttonVariants()} href={formPath}>
              {t('prepareForm')}
            </Link>
          </>
        ) : (
          <>
            {event.requires_registration ? (
              <>
                <p>
                  {form.kind === 'published'
                    ? t('formVersion', { version: form.version })
                    : t('formUnknown')}
                </p>
                <LinkRow>
                  <Link href={formPath}>{t('formLink')}</Link>
                </LinkRow>
              </>
            ) : null}
            <ActionButton
              run={async () =>
                okData(await publishEvent(id, { headers: idempotency.headers({ publish: id }) }))
              }
              confirm={t('publishConfirm')}
              onDone={refresh}
            >
              {t('publish')}
            </ActionButton>
          </>
        )}
        <details>
          <summary className="cursor-pointer py-3 font-medium">{t('otherActions')}</summary>
          <ActionButton
            run={async () => okData(await deleteEventDraft(id))}
            confirm={t('deleteConfirm', { title: event.title })}
            onDone={() => router.replace(orgPanelPaths(kind, orgId).events)}
          >
            {t('delete')}
          </ActionButton>
        </details>
      </div>
    );
  }
  if (event.status === 'published') {
    return (
      <details>
        <summary className="cursor-pointer py-3 font-medium">{t('otherActions')}</summary>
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
      </details>
    );
  }
  return null;
}
