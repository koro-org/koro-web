import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { openEventPage } from '@/features/events-manage/server/event';
import { FormBuilder } from '@/features/form-builder/components/form-builder';
import { fetchMineVersioned } from '@/features/me/server/fetch';
import { loadFormForLabels } from '@/features/my-events/server/form';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  type getEventFormDraftResponse,
  getGetEventFormDraftUrl,
} from '@/lib/api/generated/endpoints/events/events';

export const generateMetadata = orgTitle('form');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string }> };

/**
 * Kayıt formu oluşturucu (WEB-010): taslak + KVKK lint önizlemesi (`getEventFormDraft`, ETag'iyle) ve güncel yayımlanmış
 * sürüm (`getEventForm`; yayımlanmış alanların anahtarları kilitlenir).
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { event } = await openEventPage(params, 'club');
    const id = event.data.event_id;
    const [t, draft, published] = await Promise.all([
      getTranslations('formBuilder'),
      fetchMineVersioned<getEventFormDraftResponse>(getGetEventFormDraftUrl(id)),
      loadFormForLabels(id),
    ]);
    const locked = event.data.status === 'cancelled' || event.data.status === 'completed';
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik boy="kucuk">{t('title')}</PanelBaslik>
          <FormBuilder
            eventId={id}
            draft={draft.data}
            published={published?.schema ?? null}
            etag={draft.etag}
            locked={locked}
          />
        </PanelSayfa>
      </main>
    );
  });
}
