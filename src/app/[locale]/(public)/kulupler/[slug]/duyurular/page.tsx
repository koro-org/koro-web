import {
  orgPostsPageMetadata,
  type OrgPostsPageProps,
  renderOrgPostsPage,
} from '@/features/feed/server/org-posts-page';

/** Duyuru listesi (WEB-035; `renderOrgPostsPage`): yalnız public, ticari olmayan gönderiler, imleçli. */
export const generateMetadata = (props: OrgPostsPageProps) => orgPostsPageMetadata(props, 'club');

export default function Page(props: OrgPostsPageProps) {
  return renderOrgPostsPage(props, 'club');
}
