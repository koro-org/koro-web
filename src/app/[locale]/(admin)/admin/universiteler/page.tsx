import { getTranslations } from 'next-intl/server';

import { CreateUniversityForm } from '@/features/admin/directory/components/university-forms';
import { UniversityListView } from '@/features/admin/directory/components/university-list';
import { ADMIN_PAGE_SIZE, QUERY_PARAM, textParam } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import type { SearchParams } from '@/features/org/list';
import {
  getListUniversitiesUrl,
  type listUniversitiesResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { ListUniversitiesParams } from '@/lib/api/generated/model';
import { listUniversitiesQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';

export const generateMetadata = adminTitle('universities');

/**
 * Üniversiteler (WEB-015): dizin listesi (`listUniversities`, ada göre; arama metni public veri, adreste) ve yeni
 * üniversite formu (`adminCreateUniversity`, pad). Go `q` için en az 2 karakter ister; daha kısası yok sayılır.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const raw = textParam(search, QUERY_PARAM, listUniversitiesQueryQMax);
    const q = raw && raw.length >= 2 ? raw : undefined;
    const query: ListUniversitiesParams = { sort: 'name', ...(q ? { q } : {}) };
    const [t, first] = await Promise.all([
      getTranslations('admin.universities'),
      fetchMine<listUniversitiesResponse>(
        getListUniversitiesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <form role="search" aria-label={t('searchLabel')}>
          <label htmlFor="admin-university-q">{t('q')}</label>{' '}
          <input
            id="admin-university-q"
            type="search"
            name={QUERY_PARAM}
            defaultValue={q ?? ''}
            maxLength={listUniversitiesQueryQMax}
            autoComplete="off"
          />{' '}
          <button type="submit">{t('searchSubmit')}</button>
        </form>
        <UniversityListView key={q ?? ''} params={query} first={first} />
        <CreateUniversityForm />
      </main>
    );
  });
}
