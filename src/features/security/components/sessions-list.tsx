'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { listMySessions } from '@/lib/api/generated/endpoints/identity/identity';
import type { MySessionDTO, MySessionList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import type { ReauthKind } from '../reauth-kind';
import { RevokeOtherSessions } from './revoke-other-sessions';
import { RevokeSession } from './revoke-session';

/**
 * Açık oturumlarım (`listMySessions`; Go IP ve tarayıcı bilgisi döndürmez), tek tek kapatma (`RevokeSession`) ve
 * diğerlerinin hepsini kapatma (`RevokeOtherSessions`; başka oturum varsa). İkisi de yeniden doğrulama ister; bitince
 * odak başlığa geçer, sonuç duyurulur; ikisi de yapışkan üst çubuğun altından çıkar (`--ust-cubuk-yukseklik`; 8 px odak
 * halkasının payı). Bu oturum kapatılmaz; ondan çıkmak için üst şeritteki çıkış düğmesi.
 */
export function SessionsList({ first, reauth }: { first: MySessionList; reauth: ReauthKind }) {
  const t = useTranslations('security.sessions');
  const title = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<string>();
  const pages = useCursorPages<MySessionDTO>(first, (cursor) => listMySessions({ cursor }));
  const revoke = {
    reauth,
    onOpen: () => setResult(undefined),
    onRevoked: (text: string) => {
      title.current?.scrollIntoView?.({ block: 'nearest' });
      title.current?.focus({ preventScroll: true });
      setResult(text);
    },
  };

  return (
    <section aria-labelledby="sessions-title">
      <h2
        id="sessions-title"
        ref={title}
        tabIndex={-1}
        className="scroll-mt-[calc(var(--ust-cubuk-yukseklik)+8px)]"
      >
        {t('title')}
      </h2>
      <div role="status">{result ? <p>{result}</p> : null}</div>
      <RevokeOtherSessions
        {...revoke}
        available={pages.hasMore || pages.items.some((s) => !s.current)}
      />
      <CardList>
        {pages.items.map((s) => {
          const device = s.device_label || t(`clients.${s.client_kind}`);
          return (
            <CardListItem key={s.session_id}>
              <article aria-labelledby={`session-${s.session_id}`}>
                <h3 id={`session-${s.session_id}`}>
                  {device}
                  {s.current ? ` (${t('current')})` : null}
                </h3>
                <p>
                  <SessionTimes session={s} />
                </p>
                {s.current ? (
                  <p>{t('currentHint')}</p>
                ) : (
                  <RevokeSession
                    {...revoke}
                    sessionId={s.session_id}
                    device={device}
                    times={<SessionTimes session={s} />}
                  />
                )}
              </article>
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}

function SessionTimes({ session }: { session: MySessionDTO }) {
  const t = useTranslations('security.sessions');
  const format = useFormatter();
  const when = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <>
      {t('createdAt')} <time dateTime={session.created_at}>{when(session.created_at)}</time>
      {' · '}
      {t('lastSeenAt')} <time dateTime={session.last_seen_at}>{when(session.last_seen_at)}</time>
    </>
  );
}
