import { getTranslations } from 'next-intl/server';

import { Ikincil } from '@/components/koro/panel/panel-p2';
import { CompanyPicker } from '@/features/company/components/company-picker';
import { companyTitle } from '@/features/company/metadata';
import { companyTaxIdState } from '@/features/company/tax-id-status';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { fetchMine } from '@/features/me/server/fetch';
import { OrgSiteFrame } from '@/features/org/components/org-site-frame';
import { managedOrgs } from '@/features/org/roles';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { Link } from '@/i18n/navigation';
import {
  getGetOrgUrl,
  getListMyMembershipsUrl,
  type getOrgResponse,
  type listMyMembershipsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { listMyMembershipsQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';

export const generateMetadata = companyTitle('picker');

/** Durumu okunan en çok şirket (seçicide; fazlası durumsuz listelenir). */
const STATUS_READS = 20;

/**
 * Şirket paneli girişi (WEB-013 → WEB-114 koro-design `basvuru.html`): yönettiğin şirketler (`listMyMemberships`, etkin;
 * yönetim rolü ipucu) ve her birinin durumu (`getOrg`: inceleme, vergi kimliği reddi; okunamazsa çipsiz). Tek şirket
 * doğrudan panele. Kabuk dışı (oturumlu site çerçevesi); sonda aydınlatma notu.
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, page] = await Promise.all([
    getTranslations('company.create'),
    fetchMine<listMyMembershipsResponse>(
      getListMyMembershipsUrl({ status: 'active', limit: listMyMembershipsQueryLimitMax }),
    ),
  ]);
  const companies = managedOrgs(page.items, 'company');
  const more = Boolean(page.next_cursor);
  const read = companies.length > 1 || more;
  const orgs = await Promise.all(
    companies.map((c, i) =>
      read && i < STATUS_READS
        ? fetchMine<getOrgResponse>(getGetOrgUrl(c.orgId), { missing: [403, 404] })
        : null,
    ),
  );
  const items = companies.map((c, i) => {
    const org = orgs[i];
    const taxId = org ? companyTaxIdState(org.status, org.company) : undefined;
    return { ...c, ...(org ? { status: org.status } : {}), ...(taxId ? { taxId } : {}) };
  });
  return (
    <OrgSiteFrame>
      <main
        id="main"
        data-density="panel"
        className="mx-auto flex w-full max-w-170 flex-col gap-8 py-8"
      >
        <CompanyPicker items={items} more={more} />
        <Ikincil>
          {t.rich('privacy', {
            link: (chunks) => <Link href={LEGAL_PATHS.privacy_notice}>{chunks}</Link>,
          })}
        </Ikincil>
      </main>
    </OrgSiteFrame>
  );
}
