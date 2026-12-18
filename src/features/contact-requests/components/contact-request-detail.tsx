import { getFormatter, getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { Link } from '@/i18n/navigation';
import type { ContactRequestCompanyDTO } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

import { WithdrawContactRequest } from './withdraw-action';

/**
 * İletişim talebinin ayrıntısı (`getSentContactRequest`; WEB-013). Öğrenci kabul edene kadar yalnız takma adıyla
 * görünür (düzey 2 profil bağlantısı); kabulde Go `student_user_id` verir ve düzey 3 profil bağlantısı çıkar. İstemci
 * takma adı kimlikle eşlemez: bağlantı yalnız Go alanı varsa. Gönderen, oturumdaki kullanıcıysa "sen" yazılır. Kabul
 * edilen talepte konuşmaya bağlantı Go'nun `conversation_id`'siyle (BE-162b).
 */
export async function ContactRequestDetail({
  orgId,
  request: r,
  paths,
  userId,
}: {
  orgId: string;
  request: ContactRequestCompanyDTO;
  paths: OrgPanelPaths['company'];
  userId: string;
}) {
  const [t, tStatus, format] = await Promise.all([
    getTranslations('contactRequests.detail'),
    getTranslations('contactRequests.statuses'),
    getFormatter(),
  ]);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'long', timeStyle: 'short' });
  return (
    <>
      <h1>{r.subject}</h1>
      <DescriptionList>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(r.status)}>{tStatus(r.status)}</Badge>
        </dd>
        <dt>{t('student')}</dt>
        <dd>
          {r.student_user_id ? (
            <Link href={paths.student(r.student_user_id)}>{t('studentProfile')}</Link>
          ) : (
            <Link href={paths.discoveryProfile(r.anon_id)}>
              {t('anonProfile', { code: r.anon_id })}
            </Link>
          )}
        </dd>
        <dt>{t('via')}</dt>
        <dd>{t(`vias.${r.via}`)}</dd>
        <dt>{t('sender')}</dt>
        <dd>{r.sender_user_id === userId ? t('byYou') : t('byOther')}</dd>
        <dt>{t('createdAt')}</dt>
        <dd>
          <time dateTime={r.created_at}>{when(r.created_at)}</time>
        </dd>
        {r.status === 'pending' ? (
          <>
            <dt>{t('expiresAt')}</dt>
            <dd>
              <time dateTime={r.expires_at}>{when(r.expires_at)}</time>
            </dd>
          </>
        ) : null}
        {r.responded_at ? (
          <>
            <dt>{t('respondedAt')}</dt>
            <dd>
              <time dateTime={r.responded_at}>{when(r.responded_at)}</time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {r.conversation_id ? (
        <LinkRow>
          <Link href={paths.conversation(r.conversation_id)}>{t('openConversation')}</Link>
        </LinkRow>
      ) : null}
      <SectionCard aria-labelledby="contact-message-title">
        <h2 id="contact-message-title">{t('message')}</h2>
        <Paragraphs text={r.message} />
      </SectionCard>
      {r.status === 'pending' ? (
        <>
          <p>{t('withdrawNote')}</p>
          <WithdrawContactRequest orgId={orgId} requestId={r.request_id} />
        </>
      ) : null}
    </>
  );
}
