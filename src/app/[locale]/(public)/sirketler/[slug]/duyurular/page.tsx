import { CompanyHeader } from '@/features/companies/components/company-header';
import {
  orgPostsPageMetadata,
  type OrgPostsPageProps,
  renderOrgPostsPage,
} from '@/features/feed/server/org-posts-page';

/**
 * Şirketin duyuru listesi (WEB-035; `renderOrgPostsPage`): yalnız public, ticari olmayan gönderiler, imleçli. Şirket
 * sayfasının "Duyurular" sekmesi (WEB-112): baş şirketin başlığı ve sekmeleridir (rota korunur, SEO).
 */
export const generateMetadata = (props: OrgPostsPageProps) =>
  orgPostsPageMetadata(props, 'company');

export default function Page(props: OrgPostsPageProps) {
  return renderOrgPostsPage(props, 'company', async (org) => (
    <CompanyHeader org={org} tab="posts" />
  ));
}
