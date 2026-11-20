import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ClubProfile } from '@/features/clubs/components/club-profile';
import { loadClub } from '@/features/clubs/data';
import { loadOrgEvents } from '@/features/events/data';
import { ImportedEventsSection } from '@/features/imported-events/components/imported-event-list';
import { loadImportedEventsSection } from '@/features/imported-events/data';
import { OrgPagePosts } from '@/features/feed/components/org-posts';
import { requirePublicOrg } from '@/features/orgs/resolve';
import { clubPath } from '@/features/public/paths';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { summarize } from '@/features/public/text';
import { initLocale } from '@/i18n/server';

type Props = { params: Promise<{ locale: string; slug: string }> };

/**
 * Public kulüp sayfası. Veri cookie'siz ve önbellekli (`club:<slug>`); kişisel veri yok (üye listesi yok,
 * sayılar Go'da k-anonim). Yoksa gerçek 404, başka türün slug'ıysa o türün sayfasına 308. Duyurular (WEB-035)
 * cookie'siz, `club:<slug>` etiketiyle kısa ömürlü önbellekte (`OrgPagePosts`, WEB-040): Go gönderi değişince kulüp
 * etiketini de gönderir (BE-149).
 */
async function resolveClub(params: Props['params']) {
  const locale = await initLocale(params);
  const { slug } = await params;
  const org = await requirePublicOrg(slug, 'club', locale);
  const club = await loadClub(org.orgId);
  if (!club) notFound();
  return { locale, club };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, club } = await resolveClub(params);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: clubPath(club.org.slug),
    locale,
    title: club.org.name,
    description:
      summarize(club.org.description) ??
      t('clubs.metaDescription', { name: club.org.name, university: club.university.name }),
    siteName: t('common.appName'),
    ...(club.org.logoUrl ? { image: { url: club.org.logoUrl, kind: 'logo' as const } } : {}),
    indexable: !club.org.suspended,
  });
}

export default async function Page({ params }: Props) {
  const { locale, club } = await resolveClub(params);
  const [events, imported] = await Promise.all([
    loadOrgEvents(club.org),
    loadImportedEventsSection({ club_id: club.org.orgId }),
  ]);
  return (
    <ClubProfile
      club={club}
      events={events}
      url={absoluteUrl(clubPath(club.org.slug), locale, siteUrl())}
      posts={<OrgPagePosts org={club.org} />}
      imported={<ImportedEventsSection events={imported} />}
    />
  );
}
