import { notFound } from 'next/navigation';

import { ClubHeader } from '@/features/clubs/components/club-header';
import { loadClub } from '@/features/clubs/data';
import { clubPath } from '@/features/public/paths';
import { absoluteUrl, siteUrl } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';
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
    const [club, locale] = await Promise.all([loadClub(org.orgId), initLocale(props.params)]);
    if (!club) notFound();
    return (
      <ClubHeader
        club={club}
        tab="posts"
        hasPosts
        url={absoluteUrl(clubPath(club.org.slug), locale, siteUrl())}
      />
    );
  });
}
