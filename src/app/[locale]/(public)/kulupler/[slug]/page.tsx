import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { addDays, dayKey } from '@/components/koro/dates';
import { ClubProfile } from '@/features/clubs/components/club-profile';
import { loadClub, loadClubPastEvents } from '@/features/clubs/data';
import { CLUB_TAB_PARAM, type ClubView, readClubTab } from '@/features/clubs/view';
import { loadOrgEvents } from '@/features/events/data';
import { loadOrgPosts } from '@/features/feed/data';
import { loadImportedEventsSection } from '@/features/imported-events/data';
import { ORG_PAGE_POSTS } from '@/features/feed/components/org-posts';
import { requirePublicOrg } from '@/features/orgs/resolve';
import { importedEventKart, koroEventKart, sortEventCards } from '@/features/public/event-cards';
import { clubPath } from '@/features/public/paths';
import { requestNow } from '@/features/public/request-time';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { summarize } from '@/features/public/text';
import { initLocale } from '@/i18n/server';

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Geçmiş etkinliklerin günü Türkiye saatine göre (kulüp etkinliklerinin büyük çoğunluğu; Go gün sınırı da öyle). */
const CLUB_TIME_ZONE = 'Europe/Istanbul';

/** Kulüp sayfasındaki toplanan etkinlik sayısı üst sınırı (sahiplenilmemiş kulüpte etkinliklerin tamamı bunlar). */
const CLUB_IMPORTED_LIMIT = 24;

/**
 * Public kulüp sayfası (WEB-100). Veri cookie'siz ve önbellekli (`club:<slug>`); kişisel veri yok (üye listesi yok,
 * sayılar Go'da k-anonim). Yoksa gerçek 404, başka türün slug'ıysa o türün sayfasına 308. Sekme adreste
 * (`?sekme=hakkinda`; kanonik sekmesiz sayfa). Etkinlikler: yaklaşanlar (`loadOrgEvents`) + geçmiş
 * (`loadClubPastEvents`, dünün sonuna kadar) tek kartla; kulübün resmî sayfalarından toplanan yaklaşan etkinlikler
 * (WEB-092 `listImportedEvents?club_id`) aynı listeye aynı kartla girer (07 Ç-4; Go hatası yalnız onları düşürür).
 * Duyurular sekme değil, Etkinlikler akışında (koro-design#3 D3); bütün liste `/duyurular` rotasında.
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

export default async function Page({ params, searchParams }: Props) {
  const { locale, club } = await resolveClub(params);
  const tab = readClubTab((await searchParams)[CLUB_TAB_PARAM]);
  const now = await requestNow();
  const posts = await loadOrgPosts(club.org, { limit: ORG_PAGE_POSTS }).catch(() => null);
  return (
    <ClubProfile
      club={club}
      tab={tab}
      events={() => loadClubEvents(club, now)}
      posts={posts}
      url={absoluteUrl(clubPath(club.org.slug), locale, siteUrl())}
    />
  );
}

/**
 * Kulübün etkinlikleri (sekme "Etkinlikler"; `ClubProfile` deliğinde beklenir): yaklaşanlar (`loadOrgEvents`) ve
 * kulübün resmî sayfalarından toplanan yaklaşanlar (Go hatası yalnız onları düşürür) tek listede; geçmiş, dünün sonuna
 * kadar, en yeni önce.
 */
async function loadClubEvents(club: ClubView, now: number) {
  const yesterday = addDays(dayKey(now, CLUB_TIME_ZONE), -1);
  const [events, imported, past] = await Promise.all([
    loadOrgEvents(club.org),
    loadImportedEventsSection({ club_id: club.org.orgId }, CLUB_IMPORTED_LIMIT),
    loadClubPastEvents(club.org, yesterday),
  ]);
  const upcoming = sortEventCards([
    ...events.map((e) => koroEventKart(e)),
    ...imported.map((e) => importedEventKart(e)),
  ]);
  const upcomingIds = new Set(upcoming.map((e) => e.id));
  return {
    upcoming,
    past: sortEventCards(
      past.filter((e) => !upcomingIds.has(e.eventId)).map((e) => koroEventKart(e)),
      'desc',
    ),
  };
}
