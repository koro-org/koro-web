import { type InquirySearch, renderInquiries } from '@/features/club-inquiries/server/pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('receivedInquiries');

/** Talepler (WEB-189): şirketlerin üniversiteye yazdığı iş birliği talepleri (`listReceivedClubInquiries`). */
export default async function Page({ params, searchParams }: OrgRouteParams & InquirySearch) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(() => renderInquiries(ctx, searchParams));
}
