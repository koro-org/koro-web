'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listSentContactRequests } from '@/lib/api/generated/endpoints/messaging/messaging';
import type {
  ContactRequestCompanyDTO,
  ListSentContactRequestsParams,
} from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Şirketin gönderdiği iletişim talepleri (`listSentContactRequests`; WEB-013): öğrenci şirketin takma adıyla
 * (`anon_id`) görünür; konu, durum, tarih. Mesaj metni yalnız ayrıntıda. Kabul edilen talepte Go'nun `conversation_id`'siyle
 * "Konuşmaya git" (BE-162b). Devamı istemcide ham istekle.
 */
export function ContactRequestListView({
  orgId,
  filter,
  first,
}: {
  orgId: string;
  filter: Pick<ListSentContactRequestsParams, 'status'>;
  first: CursorPage<ContactRequestCompanyDTO>;
}) {
  const t = useTranslations('contactRequests');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listSentContactRequests(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId).company;
  if (pages.items.length === 0) return <EmptyState title={t('list.empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((r) => (
          <CardListItem key={r.request_id}>
            <p>
              <Link href={paths.contactRequest(r.request_id)}>{r.subject}</Link> ·{' '}
              {t(`statuses.${r.status}`)}
            </p>
            <p>
              {t('list.to', { code: r.anon_id })} ·{' '}
              <time dateTime={r.created_at}>
                {format.dateTime(new Date(r.created_at), { dateStyle: 'medium' })}
              </time>
            </p>
            {r.conversation_id ? (
              <p>
                <Link href={paths.conversation(r.conversation_id)}>
                  {t('detail.openConversation')}
                </Link>
              </p>
            ) : null}
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
