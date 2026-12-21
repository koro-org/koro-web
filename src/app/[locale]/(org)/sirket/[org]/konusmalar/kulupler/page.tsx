import { renderInquiries } from '@/features/club-inquiries/server/pages';
import { companyTitle } from '@/features/company/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = companyTitle('clubInquiries');

/** Mesajlar › Kulüpler (WEB-189): şirketin kulüp ve üniversitelere yazdığı talepler (`listSentClubInquiries`). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(() => renderInquiries(ctx));
}
