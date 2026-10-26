import { getTranslations } from 'next-intl/server';

import { companyAdminHint } from '@/features/company/roles';
import { LegalPartyList } from '@/features/legal-parties/components/legal-party-details';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CreatePartyForm } from '@/features/purchases/components/party-forms';
import {
  getListOrgLegalPartiesUrl,
  type listOrgLegalPartiesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';

export const generateMetadata = orgTitle('legalParties');

/**
 * Şirketin fatura bilgileri (alıcı yasal tarafları; WEB-013, `listOrgLegalParties` + `createBuyerLegalParty`). Liste
 * WEB-012'nin ortak bileşeniyle; sipariş için finansın doğruladığı bir taraf gerekir. Oluşturma şirket yöneticisi ipucuyla.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const [t, list] = await Promise.all([
      getTranslations('purchases.parties'),
      fetchMine<listOrgLegalPartiesResponse>(getListOrgLegalPartiesUrl(ctx.orgId)),
    ]);
    return (
      <main id="main">
        <h1>{t('pageTitle')}</h1>
        <p>{t('intro')}</p>
        <LegalPartyList
          parties={list.items.filter((p) => p.kind === 'buyer_company')}
          href={ctx.paths.legalParty}
        />
        {companyAdminHint(ctx.role) ? <CreatePartyForm orgId={ctx.orgId} /> : null}
      </main>
    );
  });
}
