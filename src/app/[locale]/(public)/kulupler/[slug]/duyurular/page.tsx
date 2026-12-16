import {
  orgPostsPageMetadata,
  type OrgPostsPageProps,
  renderOrgPostsPage,
} from '@/features/feed/server/org-posts-page';

/**
 * Kulübün bütün duyuruları (WEB-035; `renderOrgPostsPage`): yalnız public, ticari olmayan gönderiler, imleçli. Kulüp
 * sayfasında duyurular sekme değil, Etkinlikler akışındadır (koro-design#3 D3, WEB-125); bu rota oradaki "Bütün
 * duyurular" bağlantısının hedefi (rota korunur, SEO): kulüp bağlantısı + "<ad> duyuruları" başlığı.
 */
export const generateMetadata = (props: OrgPostsPageProps) => orgPostsPageMetadata(props, 'club');

export default function Page(props: OrgPostsPageProps) {
  return renderOrgPostsPage(props, 'club');
}
