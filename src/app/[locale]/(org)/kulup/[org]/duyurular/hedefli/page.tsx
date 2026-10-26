import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { audienceEstimate, clubMembersDefinition } from '@/features/outreach/estimate';
import { CreateTargetedPostForm } from '@/features/posts-manage/components/targeted-post-form';
import { loadEventOptions } from '@/features/posts-manage/server/post';
import {
  getListSegmentsUrl,
  type listSegmentsResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';

export const generateMetadata = orgTitle('newTargetedPost');

/**
 * Hedefli gönderi (`createTargetedPost`; WEB-011). Kulüp yalnız kendi üyelerini hedefler (03 k16): kitle kulübün
 * üyeleri ya da kulübün etkin bir segmenti (en çok 100; tahminleri saklanan değer, sayım harcamaz).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, events, segments] = await Promise.all([
      getTranslations('postsManage'),
      loadEventOptions(ctx.orgId),
      fetchMine<listSegmentsResponse>(getListSegmentsUrl(ctx.orgId, { limit: 100 })),
    ]);
    return (
      <main id="main">
        <h1>{t('targetedTitle')}</h1>
        <p>{t('targetedIntro')}</p>
        <CreateTargetedPostForm
          orgId={ctx.orgId}
          kind="club"
          definition={clubMembersDefinition(ctx.orgId)}
          segments={segments.items.map((s) => ({
            value: s.segment_id,
            label: s.name,
            estimate: audienceEstimate(s.count),
          }))}
          events={events}
        />
      </main>
    );
  });
}
