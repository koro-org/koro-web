import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { EventCardList } from '@/features/events/components/event-card-list';
import { OrgActions } from '@/features/follows/components/org-actions';
import type { EventCardView } from '@/features/events/view';
import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { ProfileHeader } from '@/features/public/components/profile-header';
import { labelOr } from '@/features/public/labels';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { newClubClaimPath } from '@/lib/routes';

import { clubJsonLd } from '../seo';
import type { ClubView } from '../view';

/** Kulüp sayfası (stilsiz semantik HTML; tasarım gelince yalnız sınıf/bileşen giydirilir). */
export async function ClubProfile({
  club,
  events,
  url,
  posts,
  imported,
}: {
  club: ClubView;
  events: EventCardView[];
  url: string;
  /** Duyurular bölümü (`OrgPostsSection`, WEB-035). */
  posts?: ReactNode;
  /** Kulübün resmî sayfalarından otomatik toplanan etkinlikler (`ImportedEventsSection`, WEB-092); Koro etkinliği değil. */
  imported?: ReactNode;
}) {
  const t = await getTranslations();
  const categories = await getTranslations('clubs.categories');
  const { org } = club;
  const path = clubPath(org.slug);
  return (
    <main id="main">
      <JsonLd data={clubJsonLd(club, url)} />
      <article>
        <ProfileHeader
          title={org.name}
          logo={
            org.logoUrl
              ? { src: org.logoUrl, alt: t('public.logoAlt', { name: org.name }) }
              : undefined
          }
          subtitle={club.university.name}
          badges={org.verified ? <Badge variant="success">{t('public.verified')}</Badge> : null}
        />
        {org.suspended ? (
          <Notice role="status" variant="warning" className="mb-4">
            {t('public.suspended')}
          </Notice>
        ) : null}
        {club.claimed ? null : <Notice className="mb-4">{t('clubs.unclaimed')}</Notice>}
        <Paragraphs text={org.description} />

        <SectionCard aria-labelledby="club-details">
          <h2 id="club-details">{t('public.details')}</h2>
          <DescriptionList>
            <dt>{t('clubs.university')}</dt>
            <dd>{club.university.name}</dd>
            <dt>{t('clubs.category')}</dt>
            <dd>{labelOr(categories, club.category)}</dd>
            <dt>{t('clubs.joinPolicy')}</dt>
            <dd>{t(`clubs.joinPolicies.${club.joinPolicy}`)}</dd>
            {club.membershipPrivate || club.memberCount !== null ? (
              <>
                <dt>{t('clubs.membership')}</dt>
                <dd>
                  {club.memberCount !== null
                    ? t('clubs.members', { count: club.memberCount })
                    : t('clubs.membershipPrivate')}
                </dd>
              </>
            ) : null}
            {org.followerCount !== null ? (
              <>
                <dt>{t('public.followersTitle')}</dt>
                <dd>{t('public.followers', { count: org.followerCount })}</dd>
              </>
            ) : null}
            {club.foundedYear ? (
              <>
                <dt>{t('clubs.founded')}</dt>
                <dd>{club.foundedYear}</dd>
              </>
            ) : null}
            <dt>{t('public.city')}</dt>
            <dd>{org.city ?? club.university.city}</dd>
            {org.websiteUrl ? (
              <>
                <dt>{t('public.website')}</dt>
                <dd>
                  <ExternalLink href={org.websiteUrl}>{org.websiteUrl}</ExternalLink>
                </dd>
              </>
            ) : null}
          </DescriptionList>
        </SectionCard>

        {club.socialLinks.length > 0 ? (
          <section aria-labelledby="club-social" className="mb-6">
            <h2 id="club-social">{t('clubs.social')}</h2>
            <ul className={actionBarClassName}>
              {club.socialLinks.map((l) => (
                <li key={l.network}>
                  <ExternalLink href={l.url}>{l.network}</ExternalLink>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="club-events" className="mb-6">
          <h2 id="club-events">{t('clubs.upcomingEvents')}</h2>
          {events.length > 0 ? (
            <EventCardList events={events} headingLevel={3} />
          ) : (
            <EmptyState title={t('clubs.noEvents')} />
          )}
        </section>

        {imported}

        {posts}

        {org.suspended ? null : (
          <footer className="border-t pt-4">
            <OrgActions orgId={org.orgId} joinable returnPath={path} />
            {/* Sahiplenme başvurusu (WEB-034): sahiplenilmiş kulüp de başvuru alır (birden çok yönetici); oturumsuz okuru
                proxy girişe, dönüşte forma götürür. Bağlantı herkes için aynıdır (önbellekli gövdede). */}
            <p>
              <Link href={newClubClaimPath(org.orgId)} rel="nofollow">
                {t(club.claimed ? 'clubs.claimAsAdmin' : 'clubs.claim')}
              </Link>
            </p>
          </footer>
        )}
      </article>
    </main>
  );
}
