'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { QueryStatus } from '@/components/actions/query-status';
import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { NoticeText } from '@/features/consent/notice-text';
import { collectableConsents, consentProof } from '@/features/consent/notices';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { Link, useRouter } from '@/i18n/navigation';
import { listMyConsents, useRecordMyConsent } from '@/lib/api/generated/endpoints/consent/consent';
import type {
  ConsentDTO,
  ConsentStateDTO,
  ListCurrentNoticesAudience,
  MyConsentsDTO,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { PRIVACY_SETTINGS_PATH } from '@/lib/routes';

import { PRIVACY_CONSENT_PURPOSES } from './privacy-form';

/**
 * Rızalarım (`listMyConsents` + yürürlükteki rıza metinleri): her toplanabilir amaç için metin, güncel durum ve
 * "izin ver" (gösterilen metnin kanıtıyla) / "geri çek" (her zaman serbest). Gizlilik ayarlarının aynası olan
 * amaçlar (keşfedilebilirlik, iletişim paylaşımı) ayar ile birlikte değişmeli: orada yönetilir. Toplanamayan ya da
 * etkinlik kaydına bağlı (`scope_id`) güncel rızalar yalnız geri çekilebilir. Kayıt başına verilen bir amacın
 * metni burada da çıkar (sözleşmede amacın kapsam türü yok); izin verme Go'da 422 `consent.scope_required` olur.
 * Tarihçe imleçle sayfalanır.
 */
const MIRRORED = new Set<string>(Object.values(PRIVACY_CONSENT_PURPOSES));

const stateKey = (c: { purpose_code: string; scope_id?: string }) =>
  `${c.purpose_code}:${c.scope_id ?? ''}`;

export function ConsentsManager({
  consents,
  audience,
}: {
  consents: MyConsentsDTO;
  audience: ListCurrentNoticesAudience;
}) {
  const t = useTranslations('privacy.consents');
  const notices = useCurrentNotices(audience);
  const router = useRouter();
  const { mutateAsync } = useRecordMyConsent();
  const refresh = () => router.refresh();

  const current = new Map(consents.current.map((c) => [stateKey(c), c]));
  const texts = collectableConsents(notices.data ?? []);
  const titles = new Map(texts.map((n) => [n.purpose_code, n.title]));
  const shownKeys = new Set(texts.map((n) => stateKey(n)));
  // Metinler yüklenmeden "diğer" listesi kurulmaz (yoksa her izin bir an orada görünür).
  const others = notices.data ? consents.current.filter((c) => !shownKeys.has(stateKey(c))) : [];
  const title = (purpose: string) => titles.get(purpose) ?? purpose;

  const withdraw = (c: ConsentStateDTO) => () =>
    mutateAsync({
      data: { action: 'withdrawn', purpose_code: c.purpose_code, scope_id: c.scope_id },
    });

  return (
    <>
      {/* Landmark değil: sayfanın `#izinler` bölümüyle aynı adı ("İzinler") taşırdı (axe `landmark-unique`). */}
      <div className="mb-4">
        <h2 id="consents-current">{t('currentTitle')}</h2>
        <QueryStatus query={notices} loading={t('loading')} />
        <CardList>
          {texts.map((notice) => {
            const state = current.get(stateKey(notice));
            const granted = state?.state === 'granted';
            return (
              <CardListItem key={notice.notice_version_id}>
                <article aria-labelledby={`consent-${notice.purpose_code}`}>
                  <h3 id={`consent-${notice.purpose_code}`}>{notice.title}</h3>
                  <NoticeText notice={notice} summary={t('readText')} />
                  <ConsentState state={state} />
                  {MIRRORED.has(notice.purpose_code) ? (
                    <p>
                      {t('managedInPrivacy')}{' '}
                      <Link href={PRIVACY_SETTINGS_PATH}>{t('privacyLink')}</Link>
                    </p>
                  ) : granted ? (
                    <ActionButton run={withdraw(state)} onDone={refresh}>
                      {t('withdraw')}
                    </ActionButton>
                  ) : (
                    <ActionButton
                      run={() =>
                        mutateAsync({
                          data: {
                            action: 'granted',
                            purpose_code: notice.purpose_code,
                            ...consentProof(notice),
                          },
                        })
                      }
                      onDone={refresh}
                    >
                      {t('grant')}
                    </ActionButton>
                  )}
                </article>
              </CardListItem>
            );
          })}
        </CardList>
        {notices.isSuccess && texts.length === 0 ? <p>{t('noTexts')}</p> : null}
      </div>
      {others.length > 0 ? (
        <section aria-labelledby="consents-other">
          <h2 id="consents-other">{t('otherTitle')}</h2>
          <p>{t('otherIntro')}</p>
          <CardList>
            {others.map((c) => (
              <CardListItem key={stateKey(c)}>
                {title(c.purpose_code)}
                {c.scope_id ? ` (${t('scoped')})` : null} <ConsentState state={c} />
                {c.state === 'granted' && !MIRRORED.has(c.purpose_code) ? (
                  <ActionButton run={withdraw(c)} onDone={refresh}>
                    {t('withdraw')}
                  </ActionButton>
                ) : null}
              </CardListItem>
            ))}
          </CardList>
        </section>
      ) : null}
      <ConsentHistory first={consents} title={title} />
    </>
  );
}

function ConsentState({ state }: { state?: ConsentStateDTO }) {
  const t = useTranslations('privacy.consents');
  const format = useFormatter();
  if (!state) return <p>{t('stateNone')}</p>;
  return (
    <p>
      {t(state.state === 'granted' ? 'stateGranted' : 'stateWithdrawn', {
        date: format.dateTime(new Date(state.since), { dateStyle: 'medium' }),
      })}
    </p>
  );
}

function ConsentHistory({
  first,
  title,
}: {
  first: MyConsentsDTO;
  title: (purpose: string) => string;
}) {
  const t = useTranslations('privacy.consents');
  const format = useFormatter();
  const pages = useCursorPages<ConsentDTO>(first, (cursor) => listMyConsents({ cursor }));
  return (
    <SectionCard aria-labelledby="consents-history">
      <h2 id="consents-history">{t('historyTitle')}</h2>
      {pages.items.length === 0 ? <EmptyState title={t('historyEmpty')} /> : null}
      <ol className="mb-4 list-none divide-y rounded-lg border bg-card p-0 text-sm [&>li]:px-4 [&>li]:py-2">
        {pages.items.map((item) => (
          <li key={item.consent_id}>
            <time dateTime={item.occurred_at}>
              {format.dateTime(new Date(item.occurred_at), {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>{' '}
            {t(item.action === 'granted' ? 'historyGranted' : 'historyWithdrawn', {
              purpose: title(item.purpose_code),
            })}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </SectionCard>
  );
}
