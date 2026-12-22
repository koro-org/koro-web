import { getTranslations } from 'next-intl/server';

import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE, REASON_PARAM, SORT_PARAM, TARGET_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { ReportList } from '@/features/admin/moderation/components/report-list';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListReportsResponse,
  getAdminListReportsUrl,
} from '@/lib/api/generated/endpoints/feed/feed';
import {
  type AdminListReportsParams,
  AdminListReportsReason,
  AdminListReportsStatusItem,
  AdminListReportsTargetType,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('reports');

const STATUSES = Object.values(AdminListReportsStatusItem);
const REASONS = Object.values(AdminListReportsReason);
const TARGETS = Object.values(AdminListReportsTargetType);
const NEWEST = '-created_at';

/**
 * Şikâyetler (WEB-015; `adminListReports`). Varsayılan açık ve incelemedeki şikâyetler, en eskisi önce; süzgeçler (durum,
 * neden, hedef türü, sıra) Go enum değerleri, adreste. Kurumlar arası yazışma kapalıyken (`club_inquiries_enabled`;
 * BE-304) "Talep mesajı" türü seçeneklerde yok; eski şikâyetin satırı ve adresle gelen süzgeç çalışır (WEB-210).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const reason = enumParam(search, REASON_PARAM, REASONS);
    const target = enumParam(search, TARGET_PARAM, TARGETS);
    const newest = enumParam(search, SORT_PARAM, [NEWEST] as const);
    const query: AdminListReportsParams = {
      status: status ? [status] : ['open', 'in_review'],
      ...(reason ? { reason } : {}),
      ...(target ? { target_type: target } : {}),
      ...(newest ? { sort: newest } : {}),
    };
    const [t, tStatus, tReasons, tTargets, panel, first] = await Promise.all([
      getTranslations('admin.moderation.reports'),
      getTranslations('admin.moderation.reports.statuses'),
      getTranslations('admin.moderation.reasonCodes'),
      getTranslations('admin.moderation.targets'),
      getTranslations('koro.panelSayfa'),
      fetchMine<adminListReportsResponse>(
        getAdminListReportsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    const current = {
      [STATUS_PARAM]: status,
      [REASON_PARAM]: reason,
      [TARGET_PARAM]: target,
      [SORT_PARAM]: newest,
    };
    const path = ADMIN_PATHS.reports;
    const targets = first.club_inquiries_enabled
      ? TARGETS
      : TARGETS.filter((value) => value !== AdminListReportsTargetType.club_inquiry_message);
    return (
      <AdminPage title={t('title')} help={t('help')}>
        <FilterNav
          label={t('statusFilter')}
          path={path}
          name={STATUS_PARAM}
          current={status}
          query={current}
          options={[
            { label: t('openStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          <details key={JSON.stringify(query)} className="min-w-0 flex-auto">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
              {t('filters')}
              {reason ? <> · {tReasons(reason)}</> : null}
              {target ? <> · {tTargets(target)}</> : null}
              {newest ? <> · {t('newestFirst')}</> : null}
            </summary>
            <FilterNav
              label={t('reasonFilter')}
              path={path}
              name={REASON_PARAM}
              current={reason}
              query={current}
              options={[
                { label: t('all') },
                ...REASONS.map((value) => ({ value, label: tReasons(value) })),
              ]}
            />
            <FilterNav
              label={t('targetFilter')}
              path={path}
              name={TARGET_PARAM}
              current={target}
              query={current}
              options={[
                { label: t('all') },
                ...targets.map((value) => ({ value, label: tTargets(value) })),
              ]}
            />
            <FilterNav
              label={t('sortFilter')}
              path={path}
              name={SORT_PARAM}
              current={newest}
              query={current}
              options={[{ label: t('oldestFirst') }, { value: NEWEST, label: t('newestFirst') }]}
            />
          </details>
          {status || reason || target || newest ? (
            <Link href={path} className={baglantiClassName}>
              {panel('clearFilters')}
            </Link>
          ) : null}
        </div>
        <ReportList key={JSON.stringify(query)} params={query} first={first} />
      </AdminPage>
    );
  });
}
