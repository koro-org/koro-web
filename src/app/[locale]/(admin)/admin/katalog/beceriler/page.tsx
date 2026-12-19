import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { AdminPage, AdminSearchField } from '@/features/admin/components/admin-page';
import { CreateSkillForm, SkillList } from '@/features/admin/catalog/components/skills';
import {
  ACTIVE_STATES,
  ADMIN_PAGE_SIZE,
  CATEGORY_PARAM,
  QUERY_PARAM,
  textParam,
} from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListSkillsResponse,
  getAdminListSkillsUrl,
} from '@/lib/api/generated/endpoints/directory/directory';
import { AdminListSkillsCategory, type AdminListSkillsParams } from '@/lib/api/generated/model';
import { adminListSkillsQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('skills');

const CATEGORIES = Object.values(AdminListSkillsCategory);

/**
 * Yetkinlik taksonomisi (WEB-015, WEB-020; yönetim listesi `adminListSkills` önbelleksiz: iki dil adı, pasifler dahil,
 * kategori ve durum süzgeci adreste + `adminCreateSkill`/`adminUpdateSkill`).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const category = enumParam(search, CATEGORY_PARAM, CATEGORIES);
    const raw = textParam(search, QUERY_PARAM, adminListSkillsQueryQMax);
    const q = raw && raw.length >= 2 ? raw : undefined;
    const state = enumParam(search, STATUS_PARAM, ACTIVE_STATES);
    const query: AdminListSkillsParams = {
      ...(category ? { category } : {}),
      ...(q ? { q } : {}),
      ...(state ? { state } : {}),
    };
    const current = { [CATEGORY_PARAM]: category, [QUERY_PARAM]: q, [STATUS_PARAM]: state };
    const [t, tCategories, tStates, first] = await Promise.all([
      getTranslations('admin.skills'),
      getTranslations('profile.skillCategories'),
      getTranslations('admin.states'),
      fetchMine<adminListSkillsResponse>(
        getAdminListSkillsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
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
          {category ? <input type="hidden" name={CATEGORY_PARAM} value={category} /> : null}
          {state ? <input type="hidden" name={STATUS_PARAM} value={state} /> : null}
          <AdminSearchField
            name={QUERY_PARAM}
            id="admin-skill-q"
            label={t('q')}
            value={q ?? ''}
            maxLength={adminListSkillsQueryQMax}
          />
          <button type="submit" className={buttonVariants()}>
            {t('searchSubmit')}
          </button>
        </form>
        <FilterNav
          label={t('categoryFilter')}
          path={ADMIN_PATHS.skills}
          name={CATEGORY_PARAM}
          current={category}
          query={current}
          options={[
            { label: t('all') },
            ...CATEGORIES.map((value) => ({ value, label: tCategories(value) })),
          ]}
        />
        <FilterNav
          label={t('stateFilter')}
          path={ADMIN_PATHS.skills}
          name={STATUS_PARAM}
          current={state}
          query={current}
          options={[
            { label: tStates('all') },
            ...ACTIVE_STATES.map((value) => ({ value, label: tStates(value) })),
          ]}
        />
        <SkillList key={JSON.stringify(query)} params={query} first={first} />
        <CreateSkillForm />
      </AdminPage>
    );
  });
}
