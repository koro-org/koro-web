'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { displayText } from '@/features/conversations/model';
import { Link } from '@/i18n/navigation';
import { adminListReports } from '@/lib/api/generated/endpoints/feed/feed';
import type { AdminListReportsParams, AdminReportDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Şikâyet kuyruğu (`adminListReports`; 03 §5.7 `feed.report.list`: moderatör + pad), varsayılan en eskisi önce. Satır:
 * hedefin adı (`target_name`, BE-300: gönderinin başlığı ya da kuruluşun adı) ve türü, neden, durum, tarih; ayrıntı ve
 * karar şikâyet sayfasında. Mesaj ve talep şikâyetinde, başlıksız gönderide ad gelmez: yalnız tür yazılır. Bağlantı
 * satırın tamamıyla okunur: aynı hedefin birden çok şikâyeti ve adsız satırlar birbirinden ayrılsın. Şikâyet edenin kimliği yalnız
 * ayrıntıda (yazar org hiçbir uçtan göremez). Süzgeçler Go enum'ları (adreste). Go tarafı olunan şikâyeti her hedefte sayfadan
 * çıkarır (BE-183 mesaj, BE-194 gönderi/org): sayfa kısa, hatta boş olup devam imleci taşıyabilir; boş sayfa ancak imleç yoksa "liste bitti" demektir.
 */
export function ReportList({
  params,
  first,
}: {
  params: AdminListReportsParams;
  first: CursorPage<AdminReportDTO>;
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
              <Link
                href={ADMIN_PATHS.report(r.report_id)}
                id={`report-${r.report_id}`}
                aria-labelledby={`report-${r.report_id} report-info-${r.report_id}`}
              >
                {r.target_name ? (
                  <span dir="auto" className="break-words">
                    {displayText(r.target_name)}
                  </span>
                ) : (
                  label('admin.moderation.targets', r.target_type)
                )}
              </Link>
              {' · '}
              <span id={`report-info-${r.report_id}`}>
                {r.target_name ? (
                  <>
                    {label('admin.moderation.targets', r.target_type)}
                    {' · '}
                  </>
                ) : null}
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
              </span>
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
