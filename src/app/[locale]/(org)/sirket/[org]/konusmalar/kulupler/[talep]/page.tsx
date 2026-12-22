import { type InquirySearch, renderInquiry } from '@/features/club-inquiries/server/pages';
import { companyTitle } from '@/features/company/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = companyTitle('clubInquiry');

/** Bir talep ve yazışması (`getSentClubInquiry`). Başka şirketin talebi Go’da 404. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams<{ talep: string }> & InquirySearch) {
  const ctx = await openOrgPage(params, 'company');
  const { talep } = await params;
  return guardOrgPage(() => renderInquiry(ctx, talep, searchParams));
}
