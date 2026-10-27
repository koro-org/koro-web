import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { EventCardList } from '@/features/events/components/event-card-list';
import { OrgActions } from '@/features/follows/components/org-actions';
import type { EventCardView } from '@/features/events/view';
import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { PublicImage } from '@/features/public/components/public-image';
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
}: {
  club: ClubView;
  events: EventCardView[];
  url: string;
  /** Duyurular bölümü (`OrgPostsSection`, WEB-035). */
  posts?: ReactNode;
}) {
  const t = await getTranslations();
  const categories = await getTranslations('clubs.categories');
  const { org } = club;
  const path = clubPath(org.slug);
  return (
    <main id="main">
      <JsonLd data={clubJsonLd(club, url)} />
      <article>
        <header>
          {org.logoUrl ? (
            <PublicImage src={org.logoUrl} alt={t('public.logoAlt', { name: org.name })} />
          ) : null}
          <h1>{org.name}</h1>
          <p>{club.university.name}</p>
          {org.verified ? <p>{t('public.verified')}</p> : null}
        </header>
        {org.suspended ? <p role="status">{t('public.suspended')}</p> : null}
        {club.claimed ? null : <p>{t('clubs.unclaimed')}</p>}
        <Paragraphs text={org.description} />

        <section aria-labelledby="club-details">
          <h2 id="club-details">{t('public.details')}</h2>
          <dl>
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
          </dl>
        </section>

        {club.socialLinks.length > 0 ? (
          <section aria-labelledby="club-social">
            <h2 id="club-social">{t('clubs.social')}</h2>
            <ul>
              {club.socialLinks.map((l) => (
                <li key={l.network}>
                  <ExternalLink href={l.url}>{l.network}</ExternalLink>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="club-events">
          <h2 id="club-events">{t('clubs.upcomingEvents')}</h2>
          {events.length > 0 ? (
            <EventCardList events={events} headingLevel={3} />
          ) : (
            <p>{t('clubs.noEvents')}</p>
          )}
        </section>

        {posts}

        {org.suspended ? null : (
          <footer>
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
