import { getTranslations } from 'next-intl/server';

import { LegalPartyList } from '@/features/legal-parties/components/legal-party-details';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgLegalPartiesUrl,
  type listOrgLegalPartiesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';

export const generateMetadata = orgTitle('legalParties');

/** Yasal bilgiler (`listOrgLegalParties`; WEB-012): kulübün alacaklılarının hukuki tarafları (03 k21). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, list] = await Promise.all([
      getTranslations('legalParties'),
      fetchMine<listOrgLegalPartiesResponse>(getListOrgLegalPartiesUrl(ctx.orgId)),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <LegalPartyList parties={list.items} href={ctx.paths.legalParty} />
      </main>
    );
  });
}
