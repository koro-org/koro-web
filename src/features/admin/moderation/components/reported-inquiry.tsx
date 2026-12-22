'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { DescriptionList } from '@/components/ui/description-list';
import { displayText } from '@/features/conversations/model';
import { Link } from '@/i18n/navigation';
import { adminGetReportedInquiry } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ReportedInquiryDTO } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { BreakGlassRead } from '../../components/break-glass-read';
import { useEnumLabel } from '../../components/use-enum-label';
import { explainInterested } from '../interested';

/**
 * Kurumlar arası talep şikâyetinin kopyası (WEB-203; BE-292 `adminGetReportedInquiry`): `ReportedMessages` ile aynı
 * kurallar (gerekçe ister, bir kez okunur, bellekte kalır). İki kurum ve her mesajın tarafı yazılır; kişi yoktur.
 * Yazışma kapalıysa ya da kopya gittiyse Go 404 verir: genel hata yerine nedeni söylenir.
 */
export function ReportedInquiry({ reportId }: { reportId: string }) {
  const t = useTranslations('admin.moderation.reportedInquiry');
  return (
    <BreakGlassRead
      id="admin-reported-inquiry"
      title={t('title')}
      intro={t('intro')}
      submitLabel={t('submit')}
      reasonHint={t('reasonHint')}
      ticketRef={false}
      once
      read={(headers) =>
        explainInterested(async () => {
          try {
            return okData(await adminGetReportedInquiry(reportId, { ...NO_STORE, headers }));
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              throw new FormMessageError('admin.moderation.reportedInquiry.gone');
            }
            throw error;
          }
        })
      }
    >
      {(data) => <ReportedInquiryView data={data} />}
    </BreakGlassRead>
  );
}

function ReportedInquiryView({ data }: { data: ReportedInquiryDTO }) {
  const t = useTranslations('admin.moderation.reportedInquiry');
  const tCopy = useTranslations('admin.moderation.reportedMessages');
  const label = useEnumLabel();
  const format = useFormatter();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  const org = (side: 'company' | 'host') => {
    const status = side === 'company' ? data.company_status : data.host_status;
    return (
      <>
        <dt>{t(side)}</dt>
        <dd>
          <Link href={ADMIN_PATHS.org(data[side].org_id)}>{data[side].name}</Link>
          {status ? ` · ${label('admin.orgStatuses', status)}` : null}
        </dd>
      </>
    );
  };
  return (
    <>
      <DescriptionList>
        {org('company')}
        {org('host')}
        <dt>{t('subject')}</dt>
        <dd dir="auto">{displayText(data.subject)}</dd>
        <dt>{tCopy('reportedSide')}</dt>
        <dd>{t(`sides.${data.reported_side}`)}</dd>
        <dt>{tCopy('takenAt')}</dt>
        <dd>{date(data.taken_at)}</dd>
      </DescriptionList>
      <h3>{tCopy('messagesTitle')}</h3>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {data.messages.map((m) => (
          <li
            key={m.message_id}
            className={cn(
              'min-w-0 rounded-lg border bg-card px-3 py-2',
              m.reported && 'border-destructive',
            )}
          >
            <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t(`sides.${m.sender_side}`)}</span>
              {date(m.sent_at)}
              {m.reported ? <Badge variant="destructive">{tCopy('reported')}</Badge> : null}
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
