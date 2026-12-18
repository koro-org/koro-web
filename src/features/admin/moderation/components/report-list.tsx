'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminListReports } from '@/lib/api/generated/endpoints/feed/feed';
import type {
  AdminListReportsParams,
  AdminReportDTO,
  AdminReportList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Şikâyet kuyruğu (`adminListReports`; 03 §5.7 `feed.report.list`: moderatör + pad), varsayılan en eskisi önce. Satır:
 * hedef (gönderi/org adı), neden, durum, tarih; ayrıntı ve karar şikâyet sayfasında. Şikâyet edenin kimliği yalnız
 * ayrıntıda (yazar org hiçbir uçtan göremez). Süzgeçler Go enum'ları (adreste). Go tarafı olunan şikâyeti her hedefte sayfadan
 * çıkarır (BE-183 mesaj, BE-194 gönderi/org): sayfa kısa, hatta boş olup devam imleci taşıyabilir; boş sayfa ancak imleç yoksa "liste bitti" demektir.
 */
export function ReportList({
  params,
  first,
}: {
  params: AdminListReportsParams;
  first: AdminReportList;
}) {
  const t = useTranslations('admin.moderation.reports');
  const label = useEnumLabel();
  const format = useFormatter();
  const pages = useCursorPages<AdminReportDTO>(first, (cursor) =>
    adminListReports({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0 && !pages.hasMore && !pages.errorKey) {
    return <EmptyState title={t('empty')} />;
  }
  return (
    <>
      {pages.items.length === 0 ? <p>{t('emptyPage')}</p> : null}
      <CardList>
        {pages.items.map((r) => (
          <CardListItem key={r.report_id}>
            <p>
              <Link href={ADMIN_PATHS.report(r.report_id)}>
                {r.target?.post?.title ||
                  r.target?.org.name ||
                  label('admin.moderation.targets', r.target_type)}
              </Link>
              {' · '}
              {label('admin.moderation.reasonCodes', r.reason)}
              {' · '}
              {label('admin.moderation.reports.statuses', r.status)}
              {' · '}
              <time dateTime={r.created_at}>
                {format.dateTime(new Date(r.created_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
