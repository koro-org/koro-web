'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { LoadMore } from '@/components/load-more';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { queryOrgAuditEvents } from '@/lib/api/generated/endpoints/audit/audit';
import type { AuditEventDTO, AuditEventList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { type AuditQuery, orgAuditSearch } from '../filters';
import { ActionName, useActionName } from './action-name';
import { ResourceName } from './resource-name';

const col = createDataTableColumnHelper<AuditEventDTO>();

/**
 * Şirketin denetim kaydı tablosu (koro-design `ayarlar.html` `adim=denetim`; WEB-114): Zaman · Kim · Ne · Neye. "Ne"
 * işlemin okunur adı ve altında Go'nun eylem kodu (`ActionName`, WEB-212); reddedilen ve başarısız denemede sonuç da
 * yazar, yapılmış iş gibi okunmasın. "Neye" ilgili kaydın türü (`ResourceName`, WEB-215). KVKK veri en
 * azaltma: IP, tarayıcı ve ayrıntı (metadata) gösterilmez. Devamı istemcide POST gövdesiyle (`queryOrgAuditEvents`), süzgeç aynı.
 */
export function CompanyAuditTable({
  orgId,
  query,
  first,
}: {
  orgId: string;
  query: AuditQuery;
  first: AuditEventList;
}) {
  const t = useTranslations('company.settings.audit');
  const tAudit = useTranslations('audit');
  const actionName = useActionName();
  const format = useFormatter();
  const pages = useCursorPages<AuditEventDTO>(first, (cursor) =>
    queryOrgAuditEvents(orgId, orgAuditSearch(query, ORG_PAGE_SIZE, cursor)),
  );
  const columns = [
    col.accessor('occurred_at', {
      header: t('columns.when'),
      meta: { rowHeader: true },
      cell: (c) => (
        <time dateTime={c.getValue()} className="tabular-nums">
          {format.dateTime(new Date(c.getValue()), {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </time>
      ),
    }),
    col.accessor((e) => e.actor.display ?? '', {
      id: 'actor',
      header: t('columns.who'),
      enableSorting: false,
      cell: (c) =>
        c.getValue() || (c.row.original.actor.user_id ? tAudit('unknownActor') : tAudit('system')),
    }),
    col.accessor('action', {
      header: t('columns.what'),
      enableSorting: false,
      cell: (c) => (
        <span className="flex flex-col items-start">
          <ActionName action={c.getValue()} />
          {c.row.original.outcome === 'success' ? null : (
            <span className="text-xs text-muted-foreground">
              {tAudit(`outcomes.${c.row.original.outcome}`)}
            </span>
          )}
        </span>
      ),
    }),
    col.accessor('resource_type', {
      header: t('columns.target'),
      enableSorting: false,
      cell: (c) => {
        const value = c.getValue();
        return value ? <ResourceName type={value} /> : '—';
      },
    }),
  ];
  if (pages.items.length === 0) {
    return <BosDurum kind="start" title={t('empty')} description={t('emptyBody')} />;
  }
  return (
    <>
      <DataTable
        caption={t('caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(e) => e.event_id}
        rowLabel={(e) => actionName(e.action) ?? e.action}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
