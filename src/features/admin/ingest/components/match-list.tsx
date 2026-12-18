'use client';

import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo } from 'react';

import { safeHttpUrl } from '@/components/koro/kaynak';
import { LoadMore } from '@/components/load-more';
import {
  createDataTableColumnHelper,
  DataTable,
  type DataTableColumnDef,
} from '@/components/ui/data-table';
import { Link } from '@/i18n/navigation';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { adminListIngestSources } from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminListIngestSourcesParams,
  IngestSourceDTO,
  IngestSourceList,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';
import { isMatchReview } from '../list';
import { MatchButtons, useMatchDecision } from './match-decision';
import { usePausedText } from './source-detail';

const col = createDataTableColumnHelper<IngestSourceDTO>();

/**
 * Eşleme listesi (WEB-147; `adminListIngestSources`, süzgeç `matchQuery`): kulüp, hesap (yeni sekmede profil), nereden
 * bulunduğu, ad puanı (Go'nun; 0–100), durum ve karar. Devam imleci adreste değil. Hesap adı sözcük ortasından
 * bölünmez (`break-words`: sütun en uzun sözcükten dar olmaz).
 */
export function MatchList({
  params,
  first,
  universities,
  empty,
}: {
  params: AdminListIngestSourcesParams;
  first: IngestSourceList;
  /** Üniversite kimliği → adı (public dizin). */
  universities: Readonly<Record<string, string>>;
  empty: ReactNode;
}) {
  const t = useTranslations('admin.ingest.matches');
  const pausedText = usePausedText();
  const label = useEnumLabel();
  const { ask, result, dialog } = useMatchDecision();
  const pages = useCursorPages<IngestSourceDTO>(first, (cursor) =>
    adminListIngestSources({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );

  // Sabit sütunlar: yeni hücre bileşeni satır düğmesini yeniden kurar, pencere kapanınca odak kaybolur.
  const columns = useMemo<DataTableColumnDef<IngestSourceDTO>[]>(() => {
    const state = (s: IngestSourceDTO) => {
      if (s.enabled) return t('reading');
      if (isMatchReview(s) || !s.paused_reason) return t('waiting');
      return pausedText(s) ?? '';
    };
    return [
      col.accessor((s) => s.club_name ?? '', {
        id: 'club',
        header: t('columns.club'),
        meta: { rowHeader: true },
        cell: (c) => {
          const s = c.row.original;
          return (
            <span className="flex min-w-0 flex-col">
              {s.club_id ? (
                <Link href={ADMIN_PATHS.org(s.club_id)} className="font-semibold break-words">
                  {s.club_name ?? t('clubUnknown')}
                </Link>
              ) : null}
              <span className="text-xs font-normal text-muted-foreground">
                {universities[s.university_id]}
              </span>
            </span>
          );
        },
      }),
      col.accessor('label', {
        header: t('columns.account'),
        cell: (c) => {
          const url = safeHttpUrl(c.row.original.url);
          if (!url) return <span className="break-words">{c.getValue()}</span>;
          return (
            <a
              href={url}
              target="_blank"
              rel="nofollow noopener noreferrer"
              className="break-words"
            >
              {c.getValue()}
              <ExternalLinkIcon aria-hidden="true" className="ms-1 inline size-3.5" />
              <span className="sr-only"> {t('newTab')}</span>
            </a>
          );
        },
      }),
      col.accessor((s) => s.found_via ?? '', {
        id: 'foundVia',
        header: t('columns.foundVia'),
        cell: (c) => (c.getValue() ? label('admin.ingest.matches.foundVia', c.getValue()) : '—'),
      }),
      col.accessor('club_match_score', {
        header: t('columns.score'),
        meta: { align: 'end' },
        cell: (c) => <span className="tabular-nums">{c.getValue() ?? '—'}</span>,
      }),
      col.accessor(state, { id: 'state', header: t('columns.state') }),
      col.display({
        id: 'decision',
        header: t('columns.action'),
        meta: { label: t('columns.action'), align: 'end' },
        cell: (c) => <MatchButtons source={c.row.original} ask={ask} />,
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `label` ve `pausedText` her çizimde yeni, çevirileri `t` ile değişir
  }, [t, universities, ask]);

  return (
    <>
      {result}
      <DataTable
        caption={t('caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(s) => s.id}
        rowLabel={(s) => s.label}
        columnToggle={false}
        empty={empty}
      />
      <LoadMore pages={pages} />
      {dialog}
    </>
  );
}
