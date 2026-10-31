import { orgTitle } from '@/features/org/metadata';
import type { SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CreateCompanySegmentForm } from '@/features/segments/components/company-segment-forms';
import { renderSegmentList } from '@/features/segments/server/pages';

export const generateMetadata = orgTitle('segments');

/**
 * Şirketin segmentleri (`listSegments`; WEB-046, BE-161) + yeni segment: kitle tanımı sınıf ve etkinlik boyutuyla
 * (yalnız Go'nun `targetable` dediği etkinlikler; etkinlik boyutu yalnız ticari rızalı öğrencileri sayar). Kapsam,
 * eşik (k ≥ 10) ve hak Go'da.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () =>
    renderSegmentList(ctx, await searchParams, <CreateCompanySegmentForm orgId={ctx.orgId} />),
  );
}
