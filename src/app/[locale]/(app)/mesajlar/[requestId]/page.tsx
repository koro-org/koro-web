import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { EventTime } from '@/features/events/components/event-time';
import { OrgName } from '@/features/follows/components/org-name';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { RespondForm } from '@/features/messages/components/respond-form';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  getGetMyContactRequestUrl,
  type getMyContactRequestResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';
import { MESSAGES_PATH } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; requestId: string }> };

export const generateMetadata = appTitle('contactRequest');

/** İletişim talebi ayrıntısı (`getMyContactRequest`) + bekleyen talepte yanıt formu. */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { requestId } = await params;
  if (!isUuid(requestId)) notFound();
  const request = await fetchMine<getMyContactRequestResponse>(
    getGetMyContactRequestUrl(requestId),
    { missing: [404] },
  );
  if (!request) notFound();
  const t = await getTranslations('messages');
  return (
    <main id="main">
      <article>
        <header>
          <h1>{request.subject}</h1>
          <p>
            <OrgName org={request.company} />
          </p>
        </header>
        <dl>
          <dt>{t('statusLabel')}</dt>
          <dd>{t(`statuses.${request.status}`)}</dd>
          <dt>{t('receivedAt')}</dt>
          <dd>
            <EventTime value={request.created_at} />
          </dd>
          {request.status === 'pending' ? (
            <>
              <dt>{t('expiresAt')}</dt>
              <dd>
                <EventTime value={request.expires_at} />
              </dd>
            </>
          ) : null}
          {request.responded_at ? (
            <>
              <dt>{t('respondedAt')}</dt>
              <dd>
                <EventTime value={request.responded_at} />
              </dd>
            </>
          ) : null}
          {request.opportunity_post?.title ? (
            <>
              <dt>{t('opportunity')}</dt>
              <dd>{request.opportunity_post.title}</dd>
            </>
          ) : null}
        </dl>
        <section aria-labelledby="request-message">
          <h2 id="request-message">{t('message')}</h2>
          <Paragraphs text={request.message} />
        </section>
        {request.status === 'pending' ? (
          <RespondForm requestId={request.request_id} company={request.company.name} />
        ) : null}
      </article>
      <p>
        <Link href={MESSAGES_PATH}>{t('back')}</Link>
      </p>
    </main>
  );
}
