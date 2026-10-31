'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { useRouter } from '@/i18n/navigation';
import {
  listMySessions,
  useRevokeMySession,
} from '@/lib/api/generated/endpoints/identity/identity';
import type { MySessionDTO, MySessionList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';

/**
 * Açık oturumlarım (`listMySessions`; Go IP ve tarayıcı bilgisi döndürmez) ve tek tek kapatma
 * (`revokeMySession`). Bu oturum kapatılmaz; ondan çıkmak için üst şeritteki çıkış düğmesi.
 */
export function SessionsList({ first }: { first: MySessionList }) {
  const t = useTranslations('security.sessions');
  const format = useFormatter();
  const router = useRouter();
  const { mutateAsync } = useRevokeMySession();
  const pages = useCursorPages<MySessionDTO>(first, (cursor) => listMySessions({ cursor }));
  const when = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section aria-labelledby="sessions-title">
      <h2 id="sessions-title">{t('title')}</h2>
      <CardList>
        {pages.items.map((s) => (
          <CardListItem key={s.session_id}>
            <article aria-labelledby={`session-${s.session_id}`}>
              <h3 id={`session-${s.session_id}`}>
                {s.device_label || t(`clients.${s.client_kind}`)}
                {s.current ? ` (${t('current')})` : null}
              </h3>
              <p>
                {t('createdAt')} <time dateTime={s.created_at}>{when(s.created_at)}</time>
                {' · '}
                {t('lastSeenAt')} <time dateTime={s.last_seen_at}>{when(s.last_seen_at)}</time>
              </p>
              {s.current ? (
                <p>{t('currentHint')}</p>
              ) : (
                <ActionButton
                  run={async () => okData(await mutateAsync({ sessionId: s.session_id }))}
                  onDone={() => router.refresh()}
                  confirm={t('revokeConfirm')}
                >
                  {t('revoke')}
                </ActionButton>
              )}
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
