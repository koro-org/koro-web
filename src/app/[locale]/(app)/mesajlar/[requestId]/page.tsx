import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { ME_SURFACE } from '@/features/conversations/api';
import { conversationForRequest } from '@/features/conversations/server/read';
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
import { conversationPath, MESSAGES_PATH } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; requestId: string }> };

export const generateMetadata = appTitle('contactRequest');

/**
 * İletişim talebi ayrıntısı (`getMyContactRequest`) + bekleyen talepte yanıt formu. Kabul edilen talepte konuşmaya
 * bağlantı (BE-162: kabul konuşmayı açar; WEB-047).
 */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { requestId } = await params;
  if (!isUuid(requestId)) notFound();
  const request = await fetchMine<getMyContactRequestResponse>(
    getGetMyContactRequestUrl(requestId),
    { missing: [404] },
  );
  if (!request) notFound();
  const [t, conversationId] = await Promise.all([
    getTranslations('messages'),
    request.status === 'accepted'
      ? conversationForRequest(ME_SURFACE, request.request_id)
      : undefined,
  ]);
  return (
    <main id="main">
      <article>
        <header className="mb-4">
          <h1>{request.subject}</h1>
          <p className="text-muted-foreground">
            <OrgName org={request.company} />
          </p>
        </header>
        <SectionCard>
          <DescriptionList className="mb-0">
            <dt>{t('statusLabel')}</dt>
            <dd>
              <Badge variant={statusBadgeVariant(request.status)}>
                {t(`statuses.${request.status}`)}
              </Badge>
            </dd>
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
          </DescriptionList>
        </SectionCard>
        <SectionCard aria-labelledby="request-message">
          <h2 id="request-message">{t('message')}</h2>
          <Paragraphs text={request.message} />
        </SectionCard>
        {conversationId ? (
          <p>
            <Link href={conversationPath(conversationId)}>{t('openConversation')}</Link>
          </p>
        ) : null}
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
