import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { ClubCard } from '@/features/clubs/components/club-card';
import { EventCardList } from '@/features/events/components/event-card-list';
import { PostArticle } from '@/features/feed/components/post-list';
import { PostReaderActions } from '@/features/feed/components/post-reader-actions';
import { Link } from '@/i18n/navigation';
import { INTERESTS_PATH, PRIVACY_SETTINGS_PATH } from '@/lib/routes';

import { loadRecommendations } from '../server/load';
import type { RecommendationReasonKey, RecommendationsView } from '../view';

/**
 * Panelde "Senin için" (BE-174): okuma bölümün kendi `<Suspense>` deliğinde, panelin geri kalanını bekletmez. Go
 * 403/hata → hiçbir şey çizilmez.
 */
export async function ForYou() {
  const view = await loadRecommendations();
  return view ? <ForYouSection view={view} /> : null;
}

/**
 * Önerilen etkinlik, kulüp ve fırsat çağrıları mevcut kartlarla; her kartta yalnız gerekçe rozeti (sayı/puan yok, Go
 * vermez). Fırsat kartı akıştaki gönderi kartıdır (WEB-084): beğen/kaydet yerinde durum bırakır (Go beğenilen ya da
 * kaydedilen çağrıyı sonraki okumada listeden düşürür), gizle kartı yenilemeyle düşürür.
 * Öneriler kapalıysa gizlilik ayarına bağlantılı boş durum: tercih `default` iken (reşit olmayanda ürün varsayılanı
 * kapalı) "açmak ister misin?", açıkça kapatılmışsa "kapattın". Öneriler açık ama profilde ilgi alanı yoksa (BE-204)
 * profil düzenlemedeki ilgi alanlarına bağlantı.
 */
export async function ForYouSection({ view }: { view: RecommendationsView }) {
  const t = await getTranslations('recommendations');
  const badge = (reason: RecommendationReasonKey) => <Badge>{t(`reasons.${reason}`)}</Badge>;
  return (
    <SectionCard aria-labelledby="for-you">
      <h2 id="for-you">{t('title')}</h2>
      {!view.enabled ? (
        <EmptyState
          title={view.offerToEnable ? t('offerTitle') : t('offTitle')}
          description={t('offDescription')}
          action={
            <Link href={PRIVACY_SETTINGS_PATH} className={buttonVariants({ variant: 'outline' })}>
              {t('settingsLink')}
            </Link>
          }
        />
      ) : (
        <>
          {view.suggestInterests ? (
            <LinkRow>
              <Link href={INTERESTS_PATH}>{t('interestsLink')}</Link>
            </LinkRow>
          ) : null}
          {view.events.length === 0 &&
          view.clubs.length === 0 &&
          view.opportunities.length === 0 ? (
            <EmptyState title={t('empty')} />
          ) : null}
          {view.events.length > 0 ? (
            <section aria-labelledby="for-you-events">
              <h3 id="for-you-events">{t('eventsTitle')}</h3>
              <EventCardList
                events={view.events.map((item) => item.event)}
                headingLevel={4}
                extra={(event) => {
                  const item = view.events.find((i) => i.event.eventId === event.eventId)!;
                  return (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {badge(item.reason)}
                      {item.startingSoon ? badge('startingSoon') : null}
                    </p>
                  );
                }}
              />
            </section>
          ) : null}
          {view.opportunities.length > 0 ? (
            <section aria-labelledby="for-you-opportunities">
              <h3 id="for-you-opportunities">{t('opportunitiesTitle')}</h3>
              <CardList>
                {view.opportunities.map((item) => (
                  <CardListItem key={item.post.post_id}>
                    <PostArticle
                      post={item.post}
                      headingLevel={4}
                      link
                      badges={
                        <p className="flex flex-wrap gap-1">
                          {badge(item.reason)}
                          {item.deadlineSoon ? badge('deadlineSoon') : null}
                        </p>
                      }
                      actions={
                        <PostReaderActions
                          postId={item.post.post_id}
                          viewer={item.post.viewer}
                          hide="refresh"
                        />
                      }
                    />
                  </CardListItem>
                ))}
              </CardList>
            </section>
          ) : null}
          {view.clubs.length > 0 ? (
            <section aria-labelledby="for-you-clubs">
              <h3 id="for-you-clubs">{t('clubsTitle')}</h3>
              <CardList columns={2}>
                {view.clubs.map((item) => (
                  <ClubCard key={item.club.orgId} club={item.club}>
                    <p className="flex flex-wrap gap-1">{badge(item.reason)}</p>
                  </ClubCard>
                ))}
              </CardList>
            </section>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}
