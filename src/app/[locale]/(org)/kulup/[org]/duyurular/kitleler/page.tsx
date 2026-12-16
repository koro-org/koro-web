import { orgTitle } from '@/features/org/metadata';
import type { SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { clubMembersDefinition } from '@/features/outreach/estimate';
import { CreateSegmentForm } from '@/features/segments/components/segment-forms';
import { renderSegmentList } from '@/features/segments/server/pages';

export const generateMetadata = orgTitle('segments');

/**
 * Kulübün segmentleri (`listSegments`; WEB-011) + yeni segment. Kulüp yalnız kendi üyelerini hedefler (03 k16);
 * segment hedefli gönderide kitle olarak seçilir. Liste iskeleti şirketle ortak (`renderSegmentList`).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () =>
    renderSegmentList(
      ctx,
      await searchParams,
      <CreateSegmentForm
        orgId={ctx.orgId}
        kind="club"
        definition={clubMembersDefinition(ctx.orgId)}
      />,
    ),
  );
}
