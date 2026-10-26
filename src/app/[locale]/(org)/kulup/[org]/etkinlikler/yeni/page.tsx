import { getTranslations } from 'next-intl/server';

import { loadClub } from '@/features/club/server/club';
import { CreateEventForm } from '@/features/events-manage/components/event-form';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('newEvent');

/** Yeni etkinlik (taslak; `createEvent`). "Üniversite" görünürlüğü kulübün üniversitesidir. */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, club] = await Promise.all([getTranslations('eventsManage'), loadClub(ctx.orgId)]);
    return (
      <main id="main">
        <h1>{t('newTitle')}</h1>
        <p>{t('newIntro')}</p>
        <CreateEventForm
          orgId={ctx.orgId}
          kind="club"
          universityId={club.data.university.university_id}
        />
      </main>
    );
  });
}
