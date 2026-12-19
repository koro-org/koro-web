import { getTranslations } from 'next-intl/server';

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
import { FilterNav } from '@/features/org/components/filter-nav';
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
      [QUERY_PARAM]: q,
      [TAX_ID_REVIEW_PARAM]: taxIdReview ? '1' : undefined,
    };
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        actions={
          canHint(ctx.roles, 'clubManage') ? (
            <Link className={buttonVariants({ size: 'sm' })} href={ADMIN_PATHS.newClub}>
              {t('newClubLink')}
            </Link>
          ) : null
        }
      >
        <form
          method="get"
          className="flex max-w-xl flex-wrap items-end gap-3"
          role="search"
          aria-label={t('searchLabel')}
        >
          {kind ? <input type="hidden" name={KIND_PARAM} value={kind} /> : null}
          {status ? <input type="hidden" name={STATUS_PARAM} value={status} /> : null}
          {taxIdReview ? <input type="hidden" name={TAX_ID_REVIEW_PARAM} value="1" /> : null}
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
        </form>
        <FilterNav
          label={t('kindFilter')}
          path={ADMIN_PATHS.orgs}
          name={KIND_PARAM}
          current={kind}
          query={current}
          options={[
            { label: t('all') },
            ...KINDS.map((value) => ({ value, label: tKinds(value) })),
          ]}
        />
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.orgs}
          name={STATUS_PARAM}
          current={status}
          query={current}
          options={[
            { label: t('all') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <FilterNav
          label={t('taxIdReviewFilter')}
          path={ADMIN_PATHS.orgs}
          name={TAX_ID_REVIEW_PARAM}
          current={taxIdReview ? '1' : undefined}
          query={current}
          options={[{ label: t('all') }, { value: '1', label: t('taxIdReviewPending') }]}
        />
        <OrgList key={JSON.stringify(query)} params={query} first={first} />
      </AdminPage>
    );
  });
}
