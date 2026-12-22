'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { AnswerChip } from '@/features/club-inquiries/components/answer-chip';
import { Link } from '@/i18n/navigation';
import { listPipelineItems } from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { ListPipelineItemsParams, PipelineItemDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { NO_STORE } from '@/lib/download';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { hostLine, itemTitle, PIPELINE_TIME_ZONE } from '../model';
import { StageChip } from './pipeline-forms';

const col = createDataTableColumnHelper<PipelineItemDTO>();

/** Liste sayfa boyu. */
export const PIPELINE_PAGE_SIZE = 25;

/**
 * İzlenenler listesi (WEB-187; tasarım §6.3 `DataTable`): Etkinlik / Kulüp · Etkinlik tarihi · Aşama · Sorumlu · Sonraki
 * adım · Son hareket. Sıra ve süzgeç sunucuda (`sirala`, `adim`, `sorumlu`, `asama`); tablo kendisi sıralamaz.
 * Devamı istemcide aynı süzgeçle (`useCursorPages`, imleç adreste değil). Satırın başlığı kart ayrıntısına gider.
 */
export function PipelineList({
  orgId,
  params,
  first,
}: {
  orgId: string;
  params: ListPipelineItemsParams;
  first: CursorPage<PipelineItemDTO>;
}) {
  const t = useTranslations('company.pipeline');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId);
  const pages = useCursorPages(first, (cursor) =>
    listPipelineItems(orgId, { ...params, limit: PIPELINE_PAGE_SIZE, cursor }, NO_STORE),
  );
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const none = (
    <span aria-label={t('list.none')} className="text-muted-foreground">
      —
    </span>
  );
  const columns = [
    col.accessor((item) => itemTitle(item), {
      id: 'title',
      header: t('list.columns.title'),
      enableSorting: false,
      meta: { rowHeader: true },
      cell: (c) => (
        <span className="flex min-w-0 flex-col">
          <Link href={paths.company.pipelineItem(c.row.original.item_id)} className="font-semibold">
            {c.getValue()}
          </Link>
          <span className={ikincilClassName}>{hostLine(c.row.original)}</span>
          <AnswerChip inquiry={c.row.original.inquiry} />
        </span>
      ),
    }),
    col.accessor((item) => item.event?.starts_at, {
      id: 'eventStartsAt',
      header: t('list.columns.eventStartsAt'),
      enableSorting: false,
      cell: (c) => {
        const value = c.getValue();
        return value ? (
          <time dateTime={value}>
            {format.dateTime(new Date(value), {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: PIPELINE_TIME_ZONE,
            })}
          </time>
        ) : (
          none
        );
      },
    }),
    col.accessor('stage', {
      header: t('list.columns.stage'),
      enableSorting: false,
      cell: (c) => <StageChip stage={c.getValue()} />,
    }),
    col.accessor((item) => item.assignee?.display_name, {
      id: 'assignee',
      header: t('list.columns.assignee'),
      enableSorting: false,
      cell: (c) =>
        c.getValue() || <span className="text-muted-foreground">{t('board.unassigned')}</span>,
    }),
    col.accessor('next_step', {
      header: t('list.columns.nextStep'),
      enableSorting: false,
      cell: (c) => {
        const item = c.row.original;
        if (!item.next_step && !item.next_step_on) return none;
        return (
          <span
            className={cn('flex flex-col', item.overdue && 'font-semibold text-warning-foreground')}
          >
            {item.next_step ? <span>{item.next_step}</span> : null}
            {item.next_step_on ? (
              <span className={cn(!item.overdue && ikincilClassName)}>
                <time dateTime={item.next_step_on}>{day(item.next_step_on)}</time>
                {item.overdue ? ` · ${t('overdue')}` : null}
              </span>
            ) : null}
          </span>
        );
      },
    }),
    col.accessor('last_activity_at', {
      header: t('list.columns.lastActivity'),
      enableSorting: false,
      cell: (c) => (
        <time dateTime={c.getValue()}>
          {format.dateTime(new Date(c.getValue()), {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: PIPELINE_TIME_ZONE,
          })}
        </time>
      ),
    }),
  ];
  return (
    <>
      <DataTable
        caption={t('list.caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(item) => item.item_id}
        rowLabel={(item) => itemTitle(item)}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
