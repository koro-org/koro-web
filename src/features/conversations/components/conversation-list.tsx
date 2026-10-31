'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import type { ConversationDTO, ListMyConversationsParams } from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';

import { conversationApi, conversationHref, type ConversationSurface } from '../api';
import { CONVERSATION_PAGE_SIZE, displayText } from '../model';

/**
 * Konuşma listesi (`listMyConversations` / `listOrgConversations`; WEB-047): son etkinlik azalan, durum süzgeci,
 * okunmamış sayısı, sessize alma, son mesajın kısa önizlemesi (düz metin, yön karakterleri etkisiz). Öğrenci şirketin
 * adını görür; şirket görünümünde öğrencinin kimliği yalnız Go'nun `student_user_id`'sidir (ad DTO'da yok), satır
 * "öğrenci konuşması" + açılış tarihiyle adlanır. Devamı istemcide ham istekle (imleç adrese girmez).
 */
export function ConversationList({
  surface,
  filter,
  first,
}: {
  surface: ConversationSurface;
  filter: Pick<ListMyConversationsParams, 'status'>;
  first: CursorPage<ConversationDTO>;
}) {
  const t = useTranslations('conversations');
  const format = useFormatter();
  const api = useMemo(() => conversationApi(surface), [surface]);
  const pages = useCursorPages(first, (cursor) =>
    api
      .list({ ...filter, limit: CONVERSATION_PAGE_SIZE, cursor })
      .then((data) => ({ status: 200, data })),
  );
  if (pages.items.length === 0) return <EmptyState title={t('list.empty')} />;
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <>
      <CardList>
        {pages.items.map((c) => {
          const titleId = `conversation-${c.conversation_id}`;
          const title = c.company
            ? c.company.name
            : t('list.studentConversation', {
                date: format.dateTime(new Date(c.created_at), { dateStyle: 'medium' }),
              });
          return (
            <CardListItem key={c.conversation_id}>
              <article aria-labelledby={titleId}>
                <h2 id={titleId} className="text-base">
                  <Link href={conversationHref(surface, c.conversation_id)}>{title}</Link>
                </h2>
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant={statusBadgeVariant(c.status)}>{t(`statuses.${c.status}`)}</Badge>
                  {c.unread_count > 0 ? (
                    <Badge variant="default">{t('list.unread', { count: c.unread_count })}</Badge>
                  ) : null}
                  {c.muted ? <Badge variant="outline">{t('list.muted')}</Badge> : null}
                </p>
                {c.last_message ? (
                  <p className="line-clamp-2 text-sm break-words text-muted-foreground">
                    {c.last_message.mine ? `${t('list.you')} ` : null}
                    <span dir="auto">{displayText(c.last_message.text)}</span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('list.noMessages')}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {t('list.lastActivity')}{' '}
                  <time dateTime={c.last_activity_at}>{when(c.last_activity_at)}</time>
                </p>
              </article>
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
