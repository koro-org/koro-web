import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { OrgPicker } from '@/features/org/components/org-picker';
import { managedOrgs } from '@/features/org/roles';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyMembershipsUrl,
  type listMyMembershipsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { listMyMembershipsQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';

export const generateMetadata = companyTitle('picker');

/** Şirket paneli girişi (WEB-013): yönettiğin şirketler (`listMyMemberships`, etkin; yönetim rolü ipucu). */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const page = await fetchMine<listMyMembershipsResponse>(
    getListMyMembershipsUrl({ status: 'active', limit: listMyMembershipsQueryLimitMax }),
  );
  return (
    <OrgPicker
      kind="company"
      items={managedOrgs(page.items, 'company')}
      more={Boolean(page.next_cursor)}
    />
  );
}
