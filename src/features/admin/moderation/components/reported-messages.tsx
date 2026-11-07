'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { DescriptionList } from '@/components/ui/description-list';
import { displayText } from '@/features/conversations/model';
import { Link } from '@/i18n/navigation';
import { adminGetReportedMessages } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ReportedMessagesDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { ActorRef } from '../../components/actor-ref';
import { BreakGlassRead } from '../../components/break-glass-read';
import { useEnumLabel } from '../../components/use-enum-label';
import { explainInterested } from '../interested';

/**
 * Mesaj şikâyetinin mesajları (BE-162b, Q-43; `adminGetReportedMessages`): moderatörün konuşmaya tek bakışı, şikâyet
 * anındaki kopya (şikâyet edilen mesaj + öncesindeki en çok 5 mesaj, eskiden yeniye); canlı konuşmaya yol yok. Okuma
 * yalnız düğmeyle ve gerekçeyle (`X-Koro-Access-Reason`, 10–500, RFC 8187; `BreakGlassRead`): Go her okumayı gerekçesiyle
 * denetler, taraflara bildirim gitmez (şikâyeti ele verirdi). Uç 30/saat sınırlı: sonuç bileşen belleğinde kalır, form
 * kalkar (`once`), yeniden çekilmez; adres, geçmiş, önbellek, depo yok. Mesaj metni düz metin (`displayText` +
 * `dir="auto"`).
 */
export function ReportedMessages({
  reportId,
  me,
  canReadUsers,
}: {
  reportId: string;
  me: string;
  canReadUsers: boolean;
}) {
  const t = useTranslations('admin.moderation.reportedMessages');
  return (
    <BreakGlassRead
      id="admin-reported-messages"
      title={t('title')}
      intro={t('intro')}
      submitLabel={t('submit')}
      reasonHint={t('reasonHint')}
      ticketRef={false}
      once
      read={(headers) =>
        explainInterested(async () =>
          okData(await adminGetReportedMessages(reportId, { ...NO_STORE, headers })),
        )
      }
    >
      {(data) => <ReportedMessagesView data={data} me={me} canReadUsers={canReadUsers} />}
    </BreakGlassRead>
  );
}

export function ReportedMessagesView({
  data,
  me,
  canReadUsers,
}: {
  data: ReportedMessagesDTO;
  me: string;
  canReadUsers: boolean;
}) {
  const t = useTranslations('admin.moderation.reportedMessages');
  const label = useEnumLabel();
  const format = useFormatter();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  const person = (userId: string) =>
    canReadUsers ? <ActorRef userId={userId} me={me} /> : t('hiddenUser');
  return (
    <>
      <DescriptionList>
        <dt>{t('company')}</dt>
        <dd>
          <Link href={ADMIN_PATHS.org(data.company.org_id)}>{data.company.name}</Link>
          {data.company_status ? ` · ${label('admin.orgStatuses', data.company_status)}` : null}
        </dd>
        <dt>{t('student')}</dt>
        <dd>{person(data.student_user_id)}</dd>
        <dt>{t('reportedSide')}</dt>
        <dd>{t(`sides.${data.reported_side}`)}</dd>
        <dt>{t('takenAt')}</dt>
        <dd>{date(data.taken_at)}</dd>
      </DescriptionList>
      <h3>{t('messagesTitle')}</h3>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {data.messages.map((m) => (
          <li
            key={m.message_id}
            className={cn(
              'min-w-0 rounded-lg border px-3 py-2',
              m.reported ? 'border-destructive bg-card' : 'bg-card',
            )}
          >
            <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t(`sides.${m.sender_side}`)}</span>
              {canReadUsers ? <ActorRef userId={m.sender_user_id} me={me} /> : null}
              {date(m.sent_at)}
              {m.reported ? <Badge variant="destructive">{t('reported')}</Badge> : null}
            </p>
            <p dir="auto" className="m-0 mt-1 break-words whitespace-pre-wrap">
              {displayText(m.text)}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}
