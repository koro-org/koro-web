import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EventTime } from '@/features/events/components/event-time';
import { Link } from '@/i18n/navigation';
import type { ContactRequestStudentDTO } from '@/lib/api/generated/model';
import { contactRequestPath, conversationPath } from '@/lib/routes';

/**
 * Bana gelen iletişim talepleri (`listMyContactRequests`, en yeni önce). Kabul edilen talepte Go'nun
 * `conversation_id`'siyle "Konuşmaya git" (BE-162b).
 */
export async function ContactRequestList({ items }: { items: ContactRequestStudentDTO[] }) {
  const t = await getTranslations('messages');
  return (
    <CardList>
      {items.map((r) => (
        <CardListItem key={r.request_id}>
          <article aria-labelledby={`request-${r.request_id}`}>
            <h2 id={`request-${r.request_id}`}>
              <Link href={contactRequestPath(r.request_id)}>{r.subject}</Link>
            </h2>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {r.company.name}
              <Badge variant={statusBadgeVariant(r.status)}>{t(`statuses.${r.status}`)}</Badge>
            </p>
            <p className="text-sm text-muted-foreground">
              {t('receivedAt')} <EventTime value={r.created_at} />
              {r.status === 'pending' ? (
                <>
                  {' · '}
                  {t('expiresAt')} <EventTime value={r.expires_at} />
                </>
              ) : null}
            </p>
            {r.conversation_id ? (
              <p className="text-sm">
                <Link href={conversationPath(r.conversation_id)}>{t('openConversation')}</Link>
              </p>
            ) : null}
          </article>
        </CardListItem>
      ))}
    </CardList>
  );
}
