import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { loadClub } from '@/features/club/server/club';
import { CreateEventForm } from '@/features/events-manage/components/event-form';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('newEvent');

// Hukukçu ekran uyarısını onaylayıp aydınlatma metni yayımlanana kadar kapalı.
const QUICK_IMPORT_APPROVED = false;

/** Yeni etkinlik (taslak; `createEvent`). "Üniversite" görünürlüğü kulübün üniversitesidir. */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, club] = await Promise.all([getTranslations('eventsManage'), loadClub(ctx.orgId)]);
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('newTitle')}</PanelBaslik>
          <p>{t('newIntro')}</p>
          <CreateEventForm
            key={ctx.orgId}
            quickImport={{
              approved: QUICK_IMPORT_APPROVED && ctx.role === 'club_admin',
              warning: t.has('quickImport.warning') ? t.raw('quickImport.warning') : '',
            }}
            orgId={ctx.orgId}
            kind="club"
            universityId={club.data.university.university_id}
          />
        </PanelSayfa>
      </main>
    );
  });
}
