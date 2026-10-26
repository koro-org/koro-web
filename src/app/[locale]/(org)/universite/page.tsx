import { managedOrgs } from '@/features/org/roles';
import { OrgPicker } from '@/features/org/components/org-picker';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyMembershipsUrl,
  type listMyMembershipsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { listMyMembershipsQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';

export const generateMetadata = orgTitle('universityPicker');

/** Üniversite paneli girişi (WEB-014): temsil ettiğin üniversiteler (`listMyMemberships`, etkin; rol ipucu). */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const page = await fetchMine<listMyMembershipsResponse>(
    getListMyMembershipsUrl({ status: 'active', limit: listMyMembershipsQueryLimitMax }),
  );
  return (
    <OrgPicker
      kind="university"
      items={managedOrgs(page.items, 'university')}
      more={Boolean(page.next_cursor)}
    />
  );
}
