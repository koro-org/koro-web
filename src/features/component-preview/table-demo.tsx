'use client';

import { PencilIcon, PlusIcon, RefreshCwIcon, SearchIcon, Trash2Icon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { normalizeSearch } from '@/components/ui/command';
import {
  createDataTableColumnHelper,
  DataTable,
  type DataTableColumnDef,
} from '@/components/ui/data-table';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';

import { SAMPLE_SOURCES, type SampleSource } from './sample-data';
import type { PreviewStatus } from './status';

const STATUS_VARIANT = { active: 'success', paused: 'warning', failed: 'destructive' } as const;
const col = createDataTableColumnHelper<SampleSource>();
type Mode = 'data' | 'loading' | 'empty';

/** Veri tablosu örneği: arama (yalnız bellekte), sıralama, sütun gizleme, seçim + toplu eylem, satır menüsü. */
export function DataTableDemo({ status }: { status: PreviewStatus }) {
  const t = useTranslations('componentPreview');
  const format = useFormatter();
  const [mode, setMode] = useState<Mode>('data');
  const [query, setQuery] = useState('');

  const columns: DataTableColumnDef<SampleSource>[] = [
    col.accessor('name', { header: t('table.name'), meta: { rowHeader: true } }),
    col.accessor('kind', {
      header: t('table.kind'),
      cell: (context) => t(`table.kinds.${context.row.original.kind}`),
    }),
    col.accessor('status', {
      header: t('table.status'),
      cell: (context) => (
        <Badge variant={STATUS_VARIANT[context.row.original.status]}>
          {t(`table.statuses.${context.row.original.status}`)}
        </Badge>
      ),
    }),
    col.accessor('events', {
      header: t('table.events'),
      meta: { align: 'end' },
      cell: (context) => <span className="tabular-nums">{context.getValue()}</span>,
    }),
    col.accessor('lastRun', {
      header: t('table.lastRun'),
      cell: (context) => (
        <time dateTime={context.getValue()} className="tabular-nums">
          {format.dateTime(new Date(context.getValue()), {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </time>
      ),
    }),
  ];

  const needle = normalizeSearch(query);
  const rows =
    mode === 'empty'
      ? []
      : SAMPLE_SOURCES.filter(
          (row) =>
            (status === 'all' || row.status === status) &&
            (!needle || normalizeSearch(row.name).includes(needle)),
        );

  return (
    <>
      <div role="group" aria-label={t('table.state')} className="mb-3 flex flex-wrap gap-2">
        {(['data', 'loading', 'empty'] as const).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={mode === value ? 'default' : 'outline'}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
          >
            {t(
              value === 'data'
                ? 'table.showData'
                : value === 'loading'
                  ? 'table.showLoading'
                  : 'table.showEmpty',
            )}
          </Button>
        ))}
      </div>
      <DataTable
        caption={t('table.caption')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        rowLabel={(row) => row.name}
        loading={mode === 'loading'}
        initialSorting={[{ id: 'lastRun', desc: true }]}
        empty={
          query ? (
            t('table.noResult')
          ) : (
            <span className="flex flex-col items-center gap-3">
              {t('table.empty')}
              <Button size="sm">
                <PlusIcon aria-hidden="true" />
                {t('table.add')}
              </Button>
            </span>
          )
        }
        toolbar={
          <div className="relative w-full max-w-xs">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label={t('table.search')}
              placeholder={t('table.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-10 rounded-full pl-10"
            />
          </div>
        }
        bulkActions={(selected, clear) => (
          <Button
            size="sm"
            onClick={() => {
              toast.success(`${t('table.approve')}: ${selected.map((row) => row.name).join(', ')}`);
              clear();
            }}
          >
            {t('table.approve')}
          </Button>
        )}
        rowActions={(row) => (
          <>
            <DropdownMenuItem onSelect={() => toast.info(`${t('table.runNow')}: ${row.name}`)}>
              <RefreshCwIcon aria-hidden="true" />
              {t('table.runNow')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toast.info(`${t('table.edit')}: ${row.name}`)}>
              <PencilIcon aria-hidden="true" />
              {t('table.edit')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => toast.error(`${t('table.remove')}: ${row.name}`)}
            >
              <Trash2Icon aria-hidden="true" />
              {t('table.remove')}
            </DropdownMenuItem>
          </>
        )}
      />
    </>
  );
}
