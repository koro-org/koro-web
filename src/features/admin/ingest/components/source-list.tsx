'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminListIngestSources } from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminListIngestSourcesParams,
  IngestSourceDTO,
  IngestSourceList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../list';
import { SourceBadges } from './source-badges';

/**
 * Toplama kaynakları (`adminListIngestSources`; pad). Satırda ad, tür, host, adaptör, durum rozetleri (kapalılık nedeni,
 * hata sayısı, getirisiz koşu, son hata) ve son getirme; ayrıntıya bağlantı. Devamı istemcide aynı süzgeçle.
 */
export function SourceList({
  params,
  first,
}: {
  params: AdminListIngestSourcesParams;
  first: IngestSourceList;
}) {
  const t = useTranslations('admin.ingest');
  const pages = useCursorPages<IngestSourceDTO>(first, (cursor) =>
    adminListIngestSources({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('sources.empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((s) => (
          <CardListItem key={s.id}>
            <p className="m-0">
              <Link href={ADMIN_PATHS.ingestSource(s.id)}>{s.label}</Link>
              {' · '}
              {t(`kinds.${s.kind}`)}
              {' · '}
              <span className="break-all">{s.host}</span>
              {' · '}
              <code>{s.adapter}</code>
            </p>
            <SourceBadges source={s} />
            <p className="m-0 text-sm text-muted-foreground">
              {s.last_fetched_at ? (
                <>
                  {t('sources.lastFetched')} <DateTime iso={s.last_fetched_at} />
                </>
              ) : (
                t('sources.neverFetched')
              )}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
