import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import {
  ExportListView,
  ExportRequestForm,
} from '@/features/events-manage/components/export-manager';
import { openEventPage } from '@/features/events-manage/server/event';
import { fetchMine } from '@/features/me/server/fetch';
import { loadFormForLabels } from '@/features/my-events/server/form';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { reauthKind } from '@/features/security/reauth-kind';
import {
  getListEventExportsUrl,
  type listEventExportsResponse,
} from '@/lib/api/generated/endpoints/events/events';

export const generateMetadata = orgTitle('exports');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string }> };

/** Kayıt dışa aktarma (WEB-010): talep (gerekçe + sütun + yeniden doğrulama) ve geçmiş; indirme yalnız tıklanınca. */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event } = await openEventPage(params, 'club');
    const id = event.data.event_id;
    const [t, me, first, form] = await Promise.all([
      getTranslations('eventsManage.exports'),
      getCurrentUser(),
      fetchMine<listEventExportsResponse>(getListEventExportsUrl(id, { limit: ORG_PAGE_SIZE })),
      loadFormForLabels(id),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('kvkkNote')}</p>
        <ExportRequestForm
          eventId={id}
          form={form ? { schema: form.schema } : null}
          reauth={reauthKind(ctx.mfaEnabled)}
        />
        <ExportListView eventId={id} first={first} userId={me.user_id} />
      </main>
    );
  });
}
