import { Building2Icon, GlobeIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { SosyalBaglantilar } from '@/components/koro/sosyal-baglantilar';
import { buttonVariants } from '@/components/ui/button';
import { ClaimSheet } from '@/features/club-claims/components/claim-sheet';
import { EventGrid } from '@/features/events/components/event-agenda';
import { PostSummaryList } from '@/features/feed/components/org-posts';
import type { PostPage } from '@/features/feed/data';
import { OrgActions } from '@/features/follows/components/org-actions';
import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { BackLink, SECTION_TITLE } from '@/features/public/components/page-parts';
import { Paragraphs } from '@/features/public/components/paragraphs';
import {
  SectionError,
  SectionLoading,
  settleSection,
} from '@/features/public/components/section-states';
import { signInHref } from '@/features/public/components/sign-in-action';
import { CLUBS_PATH, clubPath, orgPostsPath, universityPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { hasSessionCookie } from '@/lib/api/server';

import { clubJsonLd } from '../seo';
import { type ClubTab, type ClubView, clubSocialLinks } from '../view';
import { ClubHeader } from './club-header';

/** Kulübün etkinlikleri: yaklaşanlar (Koro + toplanan, sıralı) ve geçmiş (en yeni önce). */
export type ClubEvents = {
  upcoming: readonly EtkinlikKartiVerisi[];
  past: readonly EtkinlikKartiVerisi[];
};

/**
 * Kulüp sayfası (koro-design S1 `kulup` ve `kulup-sky-lab`; WEB-100 → WEB-109 → WEB-125). Blok sırası: "← Kulüpler"
 * → başlık (`ClubHeader`) → sekme içeriği → sahiplenilmemiş kulüpte en altta "Bu kulübü yönetiyor musun? **Sahiplen**"
 * (pencere; üst bant ya da olumsuz rozet yok, 07 §6.3). Sahiplenilmiş kulübün yöneticilik başvurusu başlığın `⋯`
 * menüsünde (koro-design#3 D2).
 * - **Etkinlikler** (varsayılan): "Yaklaşan" kart ızgarası (Koro ve toplanan etkinlik tek kartla; kendi `<Suspense>`
 *   deliğinde: iskelet, hata kutusu), yoksa "Yaklaşan etkinlik yok." + Takip et; duyuru varsa "Duyurular" (ayrı sekme
 *   değil, akışta; D3: ilk `ORG_PAGE_POSTS`, devamı duyuru listesinde); en altta "Geçmiş etkinlikler" daraltılmış
 *   (`<details>`; yoksa yok).
 * - **Hakkında** (`?sekme=hakkinda`): açıklama, üniversite, web sitesi ve sosyal bağlantılar.
 * Kişisel veri yok (üye listesi yok).
 */
export async function ClubProfile({
  club,
  tab,
  events,
  posts,
  url,
}: {
  club: ClubView;
  tab: ClubTab;
  /** Etkinlik okuması (sekme "Etkinlikler"); deliğin içinde beklenir. */
  events: () => Promise<ClubEvents>;
  /** Kulübün ilk duyuruları (`loadOrgPosts`); boşsa ya da okunamadıysa bölüm yok (07 ilke 6). */
  posts: PostPage | null;
  url: string;
}) {
  const [t, tEvents] = await Promise.all([getTranslations('clubs'), getTranslations('events')]);
  const { org } = club;
  return (
    <main id="main" className="-mt-3 sm:-mt-5">
      <JsonLd data={clubJsonLd(club, url)} />
      <BackLink href={CLUBS_PATH}>{t('listTitle')}</BackLink>
      <ClubHeader club={club} tab={tab} url={url} />
      <div className="pt-8">
        {tab === 'about' ? (
          <ClubAbout club={club} />
        ) : (
          <Suspense
            fallback={
              <section aria-labelledby="club-events">
                <h2 id="club-events" className={SECTION_TITLE}>
                  {t('upcoming')}
                </h2>
                <SectionLoading count={4} label={tEvents('loading')} />
              </section>
            }
          >
            <ClubEventSections
              club={club}
              load={events}
              posts={posts?.items.length ? <ClubPosts club={club} page={posts} /> : null}
            />
          </Suspense>
        )}
      </div>

      {org.suspended || club.claimed ? null : (
        <p className="mt-14 mb-0 flex flex-wrap items-center gap-2 text-[15px] text-muted-foreground">
          {t('claimPrompt')}
          <Suspense fallback={null}>
            <ClaimAction club={club} />
          </Suspense>
        </p>
      )}
    </main>
  );
}

async function ClubEventSections({
  club,
  load,
  posts,
}: {
  club: ClubView;
  load: () => Promise<ClubEvents>;
  /** Yaklaşan ile geçmiş arasındaki duyurular bölümü (D3). */
  posts: ReactNode;
}) {
  const t = await getTranslations('clubs');
  const result = await settleSection(load);
  const { org } = club;
  return (
    <>
      <section aria-labelledby="club-events">
        <h2 id="club-events" className={SECTION_TITLE}>
          {t('upcoming')}
        </h2>
        {!result.ok ? (
          <SectionError />
        ) : result.value.upcoming.length > 0 ? (
          <EventGrid events={result.value.upcoming} />
        ) : (
          <BosDurum
            kind="start"
            title={t('noEvents')}
            action={
              org.suspended ? undefined : (
                <OrgActions
                  orgId={org.orgId}
                  joinable={false}
                  returnPath={clubPath(org.slug)}
                  pageOrgIds={[org.orgId]}
                  cardTone="birincil"
                />
              )
            }
          />
        )}
      </section>
      {posts}
      {result.ok && result.value.past.length > 0 ? (
        <details className="group mt-8">
          <summary className="inline-flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-2xl focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <h2 className="my-0 text-[17px] leading-6 font-bold tracking-normal">
              {t('pastEvents')}
            </h2>
            <span
              aria-hidden="true"
              className="size-2.5 rotate-45 border-r-2 border-b-2 border-current group-open:-rotate-135"
            />
          </summary>
          <EventGrid events={result.value.past} className="mt-4" />
        </details>
      ) : null}
    </>
  );
}

/** "Sahiplen" penceresi (sahiplenilmemiş kulüp): oturum yoksa pencere giriş ister (Go'ya istek yok). */
async function ClaimAction({ club }: { club: ClubView }) {
  const t = await getTranslations('clubs');
  const signedIn = await hasSessionCookie();
  return (
    <ClaimSheet
      clubId={club.org.orgId}
      trigger={t('claim')}
      {...(signedIn ? {} : { signInHref: signInHref(clubPath(club.org.slug)) })}
    />
  );
}

/**
 * Etkinlikler akışındaki duyurular (D3; eski "Duyurular" sekmesi): ilk sayfa özetleri, devamı varsa kulübün duyuru
 * listesine bağlantı (`orgPostsPath`, imleçli sayfalama orada).
 */
async function ClubPosts({ club, page }: { club: ClubView; page: PostPage }) {
  const t = await getTranslations('feed.orgPosts');
  const all = orgPostsPath(club.org.kind, club.org.slug);
  return (
    <section aria-labelledby="club-posts" className="mt-12">
      <h2 id="club-posts" className={SECTION_TITLE}>
        {t('title')}
      </h2>
      <PostSummaryList items={page.items} headingLevel={3} />
      {page.nextCursor && all ? (
        <Link href={all} className={buttonVariants({ variant: 'secondary', className: 'mt-4' })}>
          {t('all')}
        </Link>
      ) : null}
    </section>
  );
}

/** "Hakkında" sekmesi: açıklama, üniversite, web sitesi, sosyal bağlantılar. Veri yoksa satır yok (07 ilke 6). */
async function ClubAbout({ club }: { club: ClubView }) {
  const t = await getTranslations('clubs');
  const { org } = club;
  const social = clubSocialLinks(club);
  return (
    <section aria-labelledby="club-about" className="max-w-[38em]">
      <h2 id="club-about" className={SECTION_TITLE}>
        {t('tabs.about')}
      </h2>
      <Paragraphs text={org.description} />
      <p className="mt-4 mb-0 flex items-center gap-2">
        <Building2Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <Link href={universityPath(club.university.universityId)}>{club.university.name}</Link>
      </p>
      {org.websiteUrl ? (
        <p className="mt-2 mb-0 flex items-center gap-2">
          <GlobeIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <ExternalLink href={org.websiteUrl}>{org.websiteUrl}</ExternalLink>
        </p>
      ) : null}
      {social.length > 0 ? (
        <SosyalBaglantilar links={social} label={t('social')} className="mt-4" />
      ) : null}
    </section>
  );
}
