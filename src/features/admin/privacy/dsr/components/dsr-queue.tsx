'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { Link } from '@/i18n/navigation';
import { adminListDataRequests } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { AdminListDataRequestsParams } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { ADMIN_PATHS } from '@/lib/routes';

import { ActorRef } from '../../../components/actor-ref';
import { DateTime } from '../../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../../list';
import { DsrDeadlineText } from '../../components/deadline-text';
import { dsrDeadline } from '../../deadlines';
import { type DsrQueueRow, toQueueRow } from '../model';

/**
 * Başvuru kuyruğu (`adminListDataRequests`; 03 §5.22 `kvkk.dsr.list`: DPO; platform yöneticisi yalnız ikinci onay
 * bekleyenleri görür, k32). Sıra Go'nun: son tarihi en yakın önce. Satırda kişi bilgisi yok (`toQueueRow`); ad,
 * e-posta, açıklama yalnız ayrıntı sayfasında. İlk sayfa sunucuda önbelleksiz, devamı istemcide ham istekle (imleç
 * adreste değil); devam sayfaları da satıra indirgenir.
 */
export function DsrQueue({
  params,
  first,
  me,
}: {
  params: AdminListDataRequestsParams;
  first: CursorPage<DsrQueueRow>;
  me: string;
}) {
  const t = useTranslations('admin.privacy.dsr');
  const pages = useCursorPages<DsrQueueRow>(first, async (cursor) => {
    const page = okData(await adminListDataRequests({ ...params, limit: ADMIN_PAGE_SIZE, cursor }));
    return {
      status: 200,
      data: { items: page.items.map(toQueueRow), next_cursor: page.next_cursor },
    };
  });
  return (
    <section aria-labelledby="admin-dsr-queue-title">
      <h2 id="admin-dsr-queue-title">{t('queueTitle')}</h2>
      {pages.items.length === 0 ? <p>{t('empty')}</p> : null}
      <ul>
        {pages.items.map((row) => (
          <li key={row.dsr_id}>
            <QueueRow row={row} me={me} />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </section>
  );
}

function QueueRow({ row, me }: { row: DsrQueueRow; me: string }) {
  const t = useTranslations('admin.privacy.dsr');
  return (
    <article aria-labelledby={`dsr-${row.dsr_id}`}>
      <h3 id={`dsr-${row.dsr_id}`}>
        <Link href={ADMIN_PATHS.dataRequest(row.dsr_id)}>{t(`types.${row.type}`)}</Link>
      </h3>
      <dl>
        <dt>{t('status')}</dt>
        <dd>{t(`statuses.${row.status}`)}</dd>
        <dt>{t('deadline')}</dt>
        <dd>
          <DsrDeadlineText deadline={dsrDeadline(row)} dueAt={row.due_at} />
        </dd>
        <dt>{t('receivedAt')}</dt>
        <dd>
          <DateTime iso={row.received_at} />
        </dd>
        <dt>{t('channel')}</dt>
        <dd>
          {t(`channels.${row.channel}`)} ·{' '}
          {row.hasAccount ? t('applicant.account') : t('applicant.noAccount')}
        </dd>
        <dt>{t('assignedTo')}</dt>
        <dd>{row.assignedTo ? <ActorRef userId={row.assignedTo} me={me} /> : t('unassigned')}</dd>
      </dl>
    </article>
  );
}
