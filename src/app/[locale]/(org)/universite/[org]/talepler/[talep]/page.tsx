import { type InquirySearch, renderInquiry } from '@/features/club-inquiries/server/pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('receivedInquiry');

/** Gelen bir talep: yazışma ve yanıt (`getReceivedClubInquiry`; ilk açılışta şirket “görüldü” görür). */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams<{ talep: string }> & InquirySearch) {
  const ctx = await openOrgPage(params, 'university');
  const { talep } = await params;
  return guardOrgPage(() => renderInquiry(ctx, talep, searchParams));
}
