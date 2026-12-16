'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, type DurumTonu } from '@/components/koro/panel/panel-p2';
import { FiltreBos, ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listSentContactRequests } from '@/lib/api/generated/endpoints/messaging/messaging';
import type {
  ContactRequestCompanyDTO,
  ListSentContactRequestsParams,
} from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { orgPanelPaths } from '@/lib/routes';

import { WithdrawContactRequest } from './withdraw-action';

const TONE: Record<ContactRequestCompanyDTO['status'], DurumTonu> = {
  pending: 'uyari',
  accepted: 'basari',
  declined: 'notr',
  expired: 'notr',
  withdrawn: 'notr',
};

const col = createDataTableColumnHelper<ContactRequestCompanyDTO>();

/**
 * Şirketin gönderdiği iletişim talepleri (`listSentContactRequests`; WEB-013 → WEB-114 koro-design
 * `iletisim-talepleri.html` tablosu): Aday (takma ad) · Konu (ayrıntıya) · Kaynak · Gönderen (sen / ekipten biri) ·
 * Gönderildi · Kalan süre (yalnız bekleyende, Go'nun `expires_at`'i) · Durum (reddedilende 90 gün notu) · eylem
 * (bekleyende onaylı "Geri çek", kabulde Go'nun `conversation_id`'siyle "Konuşmaya git"). Mesaj metni yalnız ayrıntıda.
 */
export function ContactRequestListView({
  orgId,
  userId,
  filter,
  first,
  clearHref,
}: {
  orgId: string;
  /** Oturumdaki kullanıcı ("Gönderen: Sen"). */
  userId: string;
  filter: Pick<ListSentContactRequestsParams, 'status'>;
  first: CursorPage<ContactRequestCompanyDTO>;
  clearHref: string;
}) {
  const t = useTranslations('contactRequests');
  const format = useFormatter();
  const now = useNow();
  const pages = useCursorPages(first, (cursor) =>
    listSentContactRequests(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId);
  if (pages.items.length === 0) {
    return filter.status ? (
      <FiltreBos title={t('list.filterEmpty')} clearHref={clearHref} />
    ) : (
      <BosDurum
        kind="start"
        title={t('list.empty')}
        description={t('list.emptyBody')}
        action={
          <Link
            href={paths.company.discovery}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('list.discoveryLink')}
          </Link>
        }
      />
    );
  }
  const columns = [
    col.accessor('anon_id', {
      header: t('list.columns.candidate'),
      meta: { rowHeader: true },
      cell: (c) => t('list.to', { code: c.getValue() }),
    }),
    col.accessor('subject', {
      header: t('list.columns.subject'),
      cell: (c) => (
        <Link href={paths.company.contactRequest(c.row.original.request_id)}>{c.getValue()}</Link>
      ),
    }),
    col.accessor('via', {
      header: t('list.columns.via'),
      cell: (c) => t(`detail.vias.${c.getValue()}`),
    }),
    col.accessor('sender_user_id', {
      header: t('list.columns.sender'),
      enableSorting: false,
      cell: (c) => (c.getValue() === userId ? t('detail.byYou') : t('detail.byOther')),
    }),
    col.accessor('created_at', {
      header: t('list.columns.createdAt'),
      cell: (c) => (
        <time dateTime={c.getValue()} className="whitespace-nowrap">
          {`${format.dateTime(new Date(c.getValue()), { weekday: 'short', timeZone: 'Europe/Istanbul' })} ${format.dateTime(new Date(c.getValue()), { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' })}`}
        </time>
      ),
    }),
    col.accessor('expires_at', {
      header: t('list.columns.left'),
      enableSorting: false,
      cell: (c) => {
        const value = c.getValue();
        return c.row.original.status === 'pending' && value ? (
          <time dateTime={value} className="whitespace-nowrap">
            {format.relativeTime(new Date(value), { now, unit: 'day' })}
          </time>
        ) : (
          <span aria-label={t('list.none')} className="text-muted-foreground">
            —
          </span>
        );
      },
    }),
    col.accessor('status', {
      header: t('list.columns.status'),
      cell: (c) => (
        <span className="flex flex-col items-start gap-1">
          <DurumCipi ton={TONE[c.getValue()]}>{t(`statuses.${c.getValue()}`)}</DurumCipi>
          {c.getValue() === 'declined' ? (
            <span className={ikincilClassName}>{t('list.declinedNote')}</span>
          ) : null}
        </span>
      ),
    }),
    col.display({
      id: 'eylem',
      // Prototipte sütun başlığı yalnız ekran okuyucuya ("Eylemler").
      header: () => <span className="sr-only">{t('list.columns.action')}</span>,
      meta: { label: t('list.columns.action') },
      cell: (c) => {
        const r = c.row.original;
        if (r.status === 'pending') {
          return <WithdrawContactRequest orgId={orgId} requestId={r.request_id} />;
        }
        if (r.conversation_id) {
          return (
            <Link
              href={paths.company.conversation(r.conversation_id)}
              className={buttonVariants({ size: 'sm' })}
            >
              {t('detail.openConversation')}
            </Link>
          );
        }
        return (
          <span aria-label={t('list.noAction')} className="text-muted-foreground">
            —
          </span>
        );
      },
    }),
  ];
  return (
    <>
      <DataTable
        caption={t('list.title')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(r) => r.request_id}
        rowLabel={(r) => t('list.to', { code: r.anon_id })}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
