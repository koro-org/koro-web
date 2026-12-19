import { getTranslations } from 'next-intl/server';

import { panelEtiketClassName, panelSecimClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { AdminPage, AdminSearchField } from '@/features/admin/components/admin-page';
import {
  ADMIN_PAGE_SIZE,
  flagParam,
  KIND_PARAM,
  QUERY_PARAM,
  textParam,
} from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { OrgList } from '@/features/admin/orgs/components/org-list';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  enumParam,
  type SearchParams,
  STATUS_PARAM,
  TAX_ID_REVIEW_PARAM,
} from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListOrgsResponse,
  getAdminListOrgsUrl,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import {
  type AdminListOrgsParams,
  AdminListOrgsKind,
  AdminListOrgsStatus,
} from '@/lib/api/generated/model';
import { adminListOrgsQueryQMax } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('orgs');

const KINDS = Object.values(AdminListOrgsKind);
const STATUSES = Object.values(AdminListOrgsStatus);

/**
 * Organizasyonlar (WEB-015; `adminListOrgs`). Süzgeçler (tür, durum, ad) kişisel veri değil: sayfanın adresinde, formun
 * `action`'ı yok (aynı sayfaya GET). Satırdan org'un yönetim sayfasına gidilir. Vergi kimliği kararı bekleyen şirketler
 * (BE-206 `tax_id_review=true`, WEB-091) ayrı süzgeç: diğerleriyle birleşir (Go kapalıları getirmez); kuyruk kartı ve
 * bildirim bağlantısı buraya `?vergi-incelemesi=1` ile gelir.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const kind = enumParam(search, KIND_PARAM, KINDS);
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const q = textParam(search, QUERY_PARAM, adminListOrgsQueryQMax);
    const taxIdReview = flagParam(search, TAX_ID_REVIEW_PARAM);
    const query: AdminListOrgsParams = {
      ...(kind ? { kind } : {}),
      ...(status ? { status } : {}),
      ...(q ? { q } : {}),
      ...(taxIdReview ? { tax_id_review: true } : {}),
    };
    const [t, tKinds, tStatus, first] = await Promise.all([
      getTranslations('admin.orgs'),
      getTranslations('admin.orgKinds'),
      getTranslations('admin.orgStatuses'),
      fetchMine<adminListOrgsResponse>(getAdminListOrgsUrl({ ...query, limit: ADMIN_PAGE_SIZE })),
    ]);
    const current = {
      [KIND_PARAM]: kind,
      [STATUS_PARAM]: status,
      [TAX_ID_REVIEW_PARAM]: taxIdReview ? '1' : undefined,
      [QUERY_PARAM]: q,
    };
    const filters = [
      {
        name: KIND_PARAM,
        label: t('kindFilter'),
        value: kind,
        options: KINDS.map((value) => ({ value, label: tKinds(value) })),
      },
      {
        name: STATUS_PARAM,
        label: t('statusFilter'),
        value: status,
        options: STATUSES.map((value) => ({ value, label: tStatus(value) })),
      },
      {
        name: TAX_ID_REVIEW_PARAM,
        label: t('taxIdReviewFilter'),
        value: current[TAX_ID_REVIEW_PARAM],
        options: [{ value: '1', label: t('taxIdReviewPending') }],
      },
    ];
    const pending = status === 'pending_review';
    return (
      <AdminPage
        title={taxIdReview ? t('taxReviewTitle') : pending ? t('applicationsTitle') : t('title')}
        list={{
          path: ADMIN_PATHS.orgs,
          query: current,
          label: taxIdReview ? t('backTaxReview') : pending ? t('detail.backPending') : undefined,
        }}
        actions={
          canHint(ctx.roles, 'clubManage') ? (
            <Link
              className={buttonVariants({ size: 'sm', variant: 'link' })}
              href={ADMIN_PATHS.newClub}
            >
              {t('newClubLink')}
            </Link>
          ) : null
        }
      >
        <form
          method="get"
          key={`filters-${JSON.stringify(query)}`}
          className="grid gap-3 min-[1250px]:grid-cols-[1.9fr_1fr]"
          role="search"
          aria-label={t('searchLabel')}
        >
          <div className="grid min-w-0 gap-3 min-[360px]:grid-cols-[1fr_1.4fr] sm:grid-cols-[1fr_1.3fr_1.4fr]">
            {filters.map((filter) => (
              <label
                key={filter.name}
                className="flex min-w-0 flex-col justify-end gap-1.5 min-[360px]:max-sm:last:col-span-2"
              >
                <span className={panelEtiketClassName}>{filter.label}</span>
                <select
                  className={panelSecimClassName}
                  name={filter.name}
                  defaultValue={filter.value ?? ''}
                >
                  <option value="">{t('all')}</option>
                  {filter.options.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="flex min-w-0 items-end gap-3">
            <AdminSearchField
              name={QUERY_PARAM}
              id="admin-org-q"
              label={t('q')}
              value={q ?? ''}
              maxLength={adminListOrgsQueryQMax}
            />
            <button type="submit" className={buttonVariants({ variant: 'outline' })}>
              {t('searchSubmit')}
            </button>
          </div>
        </form>
        <OrgList key={JSON.stringify(query)} params={query} first={first} />
      </AdminPage>
    );
  });
}
