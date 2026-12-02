import { notFound } from 'next/navigation';

import { ClubHeader } from '@/features/clubs/components/club-header';
import { loadClub } from '@/features/clubs/data';
import {
  orgPostsPageMetadata,
  type OrgPostsPageProps,
  renderOrgPostsPage,
} from '@/features/feed/server/org-posts-page';

/**
 * Kulübün duyuru listesi (WEB-035; `renderOrgPostsPage`): yalnız public, ticari olmayan gönderiler, imleçli. Kulüp
 * sayfasının "Duyurular" sekmesi (WEB-100): baş kulübün başlığı ve sekmeleridir (rota korunur, SEO).
 */
export const generateMetadata = (props: OrgPostsPageProps) => orgPostsPageMetadata(props, 'club');

export default function Page(props: OrgPostsPageProps) {
  return renderOrgPostsPage(props, 'club', async (org) => {
    const club = await loadClub(org.orgId);
    if (!club) notFound();
    return <ClubHeader club={club} tab="posts" hasPosts />;
  });
}
