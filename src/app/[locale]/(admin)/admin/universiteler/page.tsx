import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { AdminPage, AdminSearchField } from '@/features/admin/components/admin-page';
import { CreateUniversityForm } from '@/features/admin/directory/components/university-forms';
import { UniversityListView } from '@/features/admin/directory/components/university-list';
import { ACTIVE_STATES, ADMIN_PAGE_SIZE, QUERY_PARAM, textParam } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListUniversitiesResponse,
  getAdminListUniversitiesUrl,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { AdminListUniversitiesParams } from '@/lib/api/generated/model';
import { adminListUniversitiesQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('universities');

/**
 * Üniversiteler (WEB-015, WEB-020): yönetim listesi (`adminListUniversities`, ada göre; etkin olmayanlar dahil, durum
 * süzgeci adreste; arama metni kurum adı, kişi değil — Go'nun izin listesinde) ve yeni üniversite formu
 * (`adminCreateUniversity`, pad). Go `q` için en az 2 karakter ister; daha kısası yok sayılır.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const raw = textParam(search, QUERY_PARAM, adminListUniversitiesQueryQMax);
    const q = raw && raw.length >= 2 ? raw : undefined;
    const state = enumParam(search, STATUS_PARAM, ACTIVE_STATES);
    const query: AdminListUniversitiesParams = {
      sort: 'name',
      ...(q ? { q } : {}),
      ...(state ? { state } : {}),
    };
    const [t, tStates, first] = await Promise.all([
      getTranslations('admin.universities'),
      getTranslations('admin.states'),
      fetchMine<adminListUniversitiesResponse>(
        getAdminListUniversitiesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <form
          method="get"
          className="flex max-w-xl flex-wrap items-end gap-3"
          role="search"
          aria-label={t('searchLabel')}
        >
          {state ? <input type="hidden" name={STATUS_PARAM} value={state} /> : null}
          <AdminSearchField
            name={QUERY_PARAM}
            id="admin-university-q"
            label={t('q')}
            value={q ?? ''}
            maxLength={adminListUniversitiesQueryQMax}
          />
          <button type="submit" className={buttonVariants()}>
            {t('searchSubmit')}
          </button>
        </form>
        <FilterNav
          label={t('stateFilter')}
          path={ADMIN_PATHS.universities}
          name={STATUS_PARAM}
          current={state}
          query={{ [STATUS_PARAM]: state, [QUERY_PARAM]: q }}
          options={[
            { label: tStates('all') },
            ...ACTIVE_STATES.map((value) => ({ value, label: tStates(value) })),
          ]}
        />
        <UniversityListView key={JSON.stringify(query)} params={query} first={first} />
        <CreateUniversityForm />
      </AdminPage>
    );
  });
}
