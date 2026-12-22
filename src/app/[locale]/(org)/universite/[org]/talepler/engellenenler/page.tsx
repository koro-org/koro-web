import { renderInquiryBlocks } from '@/features/club-inquiries/server/pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('inquiryBlocks');

/** Talepler › üniversitenin talep almadığı şirketler (WEB-203; `listClubInquiryBlocks`). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(() => renderInquiryBlocks(ctx));
}
