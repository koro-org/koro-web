import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { Link } from '@/i18n/navigation';
import type { ContactRequestStudentDTO } from '@/lib/api/generated/model';
import { contactRequestPath } from '@/lib/routes';

/** Bana gelen iletişim talepleri (`listMyContactRequests`, en yeni önce). */
export async function ContactRequestList({ items }: { items: ContactRequestStudentDTO[] }) {
  const t = await getTranslations('messages');
  return (
    <ul>
      {items.map((r) => (
        <li key={r.request_id}>
          <article aria-labelledby={`request-${r.request_id}`}>
            <h2 id={`request-${r.request_id}`}>
              <Link href={contactRequestPath(r.request_id)}>{r.subject}</Link>
            </h2>
            <p>
              {r.company.name} · {t(`statuses.${r.status}`)}
            </p>
            <p>
              {t('receivedAt')} <EventTime value={r.created_at} />
              {r.status === 'pending' ? (
                <>
                  {' · '}
                  {t('expiresAt')} <EventTime value={r.expires_at} />
                </>
              ) : null}
            </p>
          </article>
        </li>
      ))}
    </ul>
  );
}
