import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { DescriptionList } from '@/components/ui/description-list';
import { EventCardGrid } from '@/features/public/components/event-card-grid';
import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { labelOr } from '@/features/public/labels';
import { universityPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { newClubClaimPath } from '@/lib/routes';

import { clubJsonLd } from '../seo';
import type { ClubView } from '../view';
import { ClubHeader } from './club-header';

/**
 * Kulüp sayfası (WEB-100; 07 §3.1, AS §4.4). Blok sırası: başlık (`ClubHeader`: kapak/bant, amblem, ad + tik, tek
 * satır bilgi, Takip et, sosyal simgeler, sekmeler) → sekme içeriği → en altta küçük "Bu kulübü yönetiyor musun?
 * Sahiplen" (Yelp deseni; sahiplenilmemiş kulüpte üst bant yok, 07 §6.3).
 * - **Etkinlikler** (varsayılan): yaklaşanlar kart ızgarası (Koro ve toplanan etkinlik tek kartla, 07 Ç-4; sıralı),
 *   altında "Geçmiş etkinlikler" daraltılmış (`<details>`; yoksa bölüm yok).
 * - **Hakkında** (`?sekme=hakkinda`): açıklama ve bilgiler. İlk ekranda açıklama paragrafı yok (07 ilke 2).
 * Kişisel veri yok (üye listesi yok, sayılar Go'da k-anonim).
 */
export async function ClubProfile({
  club,
  tab,
  upcoming,
  past,
  hasPosts,
  url,
  now,
}: {
  club: ClubView;
  tab: 'events' | 'about';
  /** Yaklaşan etkinlikler (Koro + toplanan), başlangıca göre sıralı. */
  upcoming: readonly EtkinlikKartiVerisi[];
  /** Geçmiş etkinlikler, en yeni önce. */
  past: readonly EtkinlikKartiVerisi[];
  /** Duyurular sekmesi yalnız duyuru varken (07 ilke 6). */
  hasPosts: boolean;
  url: string;
  /** İstek anı ("Bugün" rozeti). */
  now?: number;
}) {
  const t = await getTranslations('clubs');
  const { org } = club;
  return (
    <main id="main">
      <JsonLd data={clubJsonLd(club, url)} />
      <ClubHeader club={club} tab={tab} hasPosts={hasPosts} />
      {tab === 'about' ? (
        <ClubAbout club={club} />
      ) : (
        <>
          <section aria-labelledby="club-events" className="mb-10">
            <h2 id="club-events" className="sr-only">
              {t('upcomingEvents')}
            </h2>
            {upcoming.length > 0 ? (
              <EventCardGrid events={upcoming} {...(now !== undefined ? { now } : {})} />
            ) : (
              <BosDurum kind="start" title={t('noEvents')} />
            )}
          </section>
          {past.length > 0 ? (
            <details className="group mb-10">
              <summary className="mb-4 inline-flex min-h-11 cursor-pointer items-center gap-2 text-xl font-bold">
                <h2 className="my-0 text-xl">{t('pastEvents')}</h2>
              </summary>
              <EventCardGrid events={past} />
            </details>
          ) : null}
        </>
      )}

      {org.suspended ? null : (
        <footer className="mt-12 border-t pt-6 text-sm text-muted-foreground">
          {/* Sahiplenme başvurusu (WEB-034): sahiplenilmiş kulüp de başvuru alır (birden çok yönetici); oturumsuz okuru
              proxy girişe, dönüşte forma götürür. Bağlantı herkes için aynıdır (önbellekli gövdede). */}
          <p className="m-0">
            {t(club.claimed ? 'adminPrompt' : 'claimPrompt')}{' '}
            <Link
              href={newClubClaimPath(org.orgId)}
              rel="nofollow"
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              {t(club.claimed ? 'claimAsAdmin' : 'claim')}
            </Link>
          </p>
        </footer>
      )}
    </main>
  );
}

/** "Hakkında" sekmesi: açıklama ve bilgiler. Veri yoksa satır yok (07 ilke 6). */
async function ClubAbout({ club }: { club: ClubView }) {
  const [t, tPublic, categories] = await Promise.all([
    getTranslations('clubs'),
    getTranslations('public'),
    getTranslations('clubs.categories'),
  ]);
  const { org } = club;
  return (
    <section aria-labelledby="club-about" className="mb-10 max-w-3xl">
      <h2 id="club-about">{t('tabs.about')}</h2>
      <Paragraphs text={org.description} />
      <DescriptionList>
        <dt>{t('university')}</dt>
        <dd>
          <Link href={universityPath(club.university.universityId)}>{club.university.name}</Link>
        </dd>
        <dt>{t('category')}</dt>
        <dd>{labelOr(categories, club.category)}</dd>
        <dt>{t('joinPolicy')}</dt>
        <dd>{t(`joinPolicies.${club.joinPolicy}`)}</dd>
        {club.membershipPrivate || club.memberCount !== null ? (
          <>
            <dt>{t('membership')}</dt>
            <dd>
              {club.memberCount !== null
                ? t('members', { count: club.memberCount })
                : t('membershipPrivate')}
            </dd>
          </>
        ) : null}
        {club.foundedYear ? (
          <>
            <dt>{t('founded')}</dt>
            <dd>{club.foundedYear}</dd>
          </>
        ) : null}
        <dt>{tPublic('city')}</dt>
        <dd>{org.city ?? club.university.city}</dd>
        {org.websiteUrl ? (
          <>
            <dt>{tPublic('website')}</dt>
            <dd>
              <ExternalLink href={org.websiteUrl}>{org.websiteUrl}</ExternalLink>
            </dd>
          </>
        ) : null}
      </DescriptionList>
    </section>
  );
}
