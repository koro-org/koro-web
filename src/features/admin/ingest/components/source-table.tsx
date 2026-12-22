'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { LoadMore } from '@/components/load-more';
import {
  createDataTableColumnHelper,
  DataTable,
  type DataTableColumnDef,
} from '@/components/ui/data-table';
import { Badge } from '@/components/ui/badge';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Link, useRouter } from '@/i18n/navigation';
import { adminListIngestSources } from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminListIngestSourcesParams,
  IngestSourceDTO,
  IngestSourceList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { ADMIN_PAGE_SIZE } from '../../list';
import { isMatchReview, isOptedOut, sourcePanelHref } from '../list';
import { HealthBadge, useKindLabel, useSourceActions } from './source-detail';

const col = createDataTableColumnHelper<IngestSourceDTO>();

/**
 * Kaynak tablosu (07 §4.3 PL): ad (satır başlığı, bağlantı → yan panel `?secili=`; altında gri host · tür),
 * üniversite, 4 durumlu çip, son çekim (göreli; üzerine gelince tam tarih), bu ayki ücretli çağrı (sağa yaslı; BE-231
 * `month_calls`). Satır sonu `⋯`: Şimdi çek, Duraklat/Sürdür, Sıklığı değiştir (paneli ayarlarla açar);
 * hesabı çıkmış (`isOptedOut`) ya da eşleme onayı bekleyen (`isMatchReview`) kaynakta yalnız Ayrıntıyı aç.
 * Devamı imleçli, imleç adreste değil.
 */
export function SourceTable({
  params,
  first,
  universities,
  now,
  empty,
  query,
}: {
  params: AdminListIngestSourcesParams;
  first: IngestSourceList;
  /** Üniversite kimliği → adı (public dizin). */
  universities: Readonly<Record<string, string>>;
  /** Göreli zamanın tabanı (sunucunun anı; hidrasyon farkı olmasın). */
  now: string;
  empty: ReactNode;
  /** Listenin adres süzgeci (panel bağlantısı korur). */
  query: Readonly<Record<string, string>>;
}) {
  const t = useTranslations('admin.ingest.sources');
  const format = useFormatter();
  const kind = useKindLabel();
  const router = useRouter();
  const actions = useSourceActions();
  const pages = useCursorPages<IngestSourceDTO>(first, (cursor) =>
    adminListIngestSources({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  const base = new Date(now);

  const columns: DataTableColumnDef<IngestSourceDTO>[] = [
    col.accessor('label', {
      header: t('columns.name'),
      meta: { rowHeader: true },
      cell: (c) => {
        const s = c.row.original;
        return (
          <span className="flex min-w-0 flex-col">
            <Link href={sourcePanelHref(s.id, query)} scroll={false} className="font-semibold">
              {s.label}
            </Link>
            <span className="text-xs font-normal wrap-anywhere text-muted-foreground">
              {s.host} · {kind(s.kind, s.adapter)}
            </span>
          </span>
        );
      },
    }),
    col.accessor((s) => universities[s.university_id] ?? '', {
      id: 'university',
      header: t('columns.university'),
      cell: (c) => c.getValue() || '—',
    }),
    col.accessor('health', {
      header: t('columns.health'),
      cell: (c) =>
        isMatchReview(c.row.original) ? (
          <Badge variant="outline">{t('matchPending')}</Badge>
        ) : (
          <HealthBadge health={c.getValue()} />
        ),
    }),
    col.accessor((s) => s.last_run_at ?? '', {
      id: 'lastRun',
      header: t('columns.lastRun'),
      cell: (c) => {
        const iso = c.row.original.last_run_at;
        if (!iso) return <span className="text-muted-foreground">{t('never')}</span>;
        const at = new Date(iso);
        return (
          <time
            dateTime={iso}
            title={format.dateTime(at, { dateStyle: 'medium', timeStyle: 'short' })}
            className="tabular-nums"
          >
            {format.relativeTime(at, base)}
          </time>
        );
      },
    }),
    col.accessor('month_calls', {
      header: t('columns.calls'),
      meta: { align: 'end' },
      cell: (c) => <span className="tabular-nums">{format.number(c.getValue())}</span>,
    }),
  ];

  return (
    <>
      <DataTable
        caption={t('title')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(s) => s.id}
        rowLabel={(s) => s.label}
        columnToggle={false}
        empty={empty}
        rowActions={(s) => {
          const held = isOptedOut(s) || isMatchReview(s);
          return (
            <>
              {s.enabled ? (
                <DropdownMenuItem onSelect={() => void actions.runNow(s)}>
                  {t('runNow')}
                </DropdownMenuItem>
              ) : null}
              {held ? null : (
                <DropdownMenuItem onSelect={() => void actions.setEnabled(s, !s.enabled)}>
                  {s.enabled ? t('pause') : t('resume')}
                </DropdownMenuItem>
              )}
              {s.interval_hours > 0 || held ? (
                <DropdownMenuItem
                  onSelect={() => router.push(sourcePanelHref(s.id, query), { scroll: false })}
                >
                  {held ? t('view') : t('interval')}
                </DropdownMenuItem>
              ) : null}
            </>
          );
        }}
      />
      <LoadMore pages={pages} />
    </>
  );
}
