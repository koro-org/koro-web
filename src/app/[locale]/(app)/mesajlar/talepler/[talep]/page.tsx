import { getFormatter, getTimeZone, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { wholePage } from '@/components/shell/whole-page';
import { KoroDurum } from '@/features/me/components/site-page';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { ConversationHeader } from '@/features/messages/components/conversation-header';
import { RespondForm } from '@/features/messages/components/respond-form';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { postPath } from '@/features/public/paths';
import { Link, redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  getGetMyContactRequestUrl,
  type getMyContactRequestResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';
import { conversationPath } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; talep: string }> };

export const generateMetadata = appTitle('contactRequest');

const TONE = { pending: 'bekleme', accepted: 'kayitli' } as const;

/**
 * İletişim talebi (koro-design B20 `konusma.html` talep/suresi/reddedildi hâlleri, WEB-111; `getMyContactRequest`):
 * şirketin mesajı, ilgili fırsat, bekleyen talepte "Yanıtın" (`RespondForm`), sonuçlanmışta sonuç kutusu. Kabul
 * edilmiş ve konuşması olan talep konuşmaya yönlenir (kabul doğrudan konuşmayı açar). Başkasının ya da bilinmeyen
 * talep 404.
 */
async function Page({ params }: Props) {
  const locale = await initLocale(params);
  const { talep } = await params;
  if (!isUuid(talep)) notFound();
  const request = await fetchMine<getMyContactRequestResponse>(getGetMyContactRequestUrl(talep), {
    missing: [404],
  });
  if (!request) notFound();
  if (request.status === 'accepted' && request.conversation_id) {
    return redirect({ href: conversationPath(request.conversation_id), locale });
  }
  const [t, format, timeZone] = await Promise.all([
    getTranslations('messages'),
    getFormatter(),
    getTimeZone(),
  ]);
  const company = request.company.name;
  const opportunity = request.opportunity_post;
  const outcome =
    request.status === 'expired'
      ? {
          title: t('outcome.expiredTitle'),
          body: t('outcome.expiredBody', {
            date: format.dateTime(new Date(request.expires_at), {
              day: 'numeric',
              month: 'long',
              timeZone,
            }),
            company,
          }),
        }
      : request.status === 'declined'
        ? { title: t('outcome.declinedTitle'), body: t('outcome.declinedBody', { company }) }
        : request.status === 'withdrawn'
          ? { title: t('outcome.withdrawnTitle'), body: t('outcome.withdrawnBody', { company }) }
          : request.status === 'accepted'
            ? { title: t('outcome.acceptedTitle'), body: t('outcome.acceptedBody', { company }) }
            : null;
  return (
    <article>
      <ConversationHeader
        company={company}
        orgId={request.company.org_id}
        subject={request.subject}
        status={
          <KoroDurum
            tur={request.status in TONE ? TONE[request.status as keyof typeof TONE] : 'dolu'}
          >
            {t(`statuses.${request.status}`)}
          </KoroDurum>
        }
      />
      <section aria-labelledby="talep-baslik" className="flex flex-col gap-5 [&_p]:mb-0">
        <h2 id="talep-baslik" className="sr-only">
          {t('requestHeading')}
        </h2>
        <blockquote
          dir="auto"
          className="m-0 rounded-[20px] bg-muted px-5 py-4 text-lg leading-[1.45]"
        >
          <Paragraphs text={request.message} />
        </blockquote>
        {opportunity?.title ? (
          <p>
            {t('opportunityLabel')}{' '}
            <Link href={postPath(opportunity.post_id)} className="font-semibold">
              {opportunity.title}
            </Link>
          </p>
        ) : null}
        {request.status === 'pending' ? (
          <RespondForm requestId={request.request_id} company={company} />
        ) : outcome ? (
          <div className="flex flex-col gap-1.5 rounded-koro-kart bg-muted p-5">
            <p className="text-lg font-bold">{outcome.title}</p>
            <p className="text-muted-foreground">{outcome.body}</p>
          </div>
        ) : null}
      </section>
    </article>
  );
}

export default wholePage(Page);
