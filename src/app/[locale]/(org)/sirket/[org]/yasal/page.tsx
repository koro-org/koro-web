import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { companyAdminHint } from '@/features/company/roles';
import { toPartyRow } from '@/features/legal-parties/company-party-row';
import { CompanyPartyTable } from '@/features/legal-parties/components/company-parties';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { NewPartySheet } from '@/features/purchases/components/party-forms';
import {
  getListOrgLegalPartiesUrl,
  type listOrgLegalPartiesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';

export const generateMetadata = orgTitle('legalParties');

/**
 * Finans: Fatura bilgileri (alıcı yasal tarafları; WEB-013 `listOrgLegalParties` → WEB-114 koro-design `finans.html`
 * `durum=bilgiler|bilgiler-bos`): başlık "Finans" + "Fatura bilgisi ekle" (yan panel, `createBuyerLegalParty`), tablo ve
 * doğrulama notu. Sepetteki "Fatura bilgisi ekle" buraya gelir. Recruiter'a "yalnız yöneticilere açık" ekranı.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('company.finance');
    if (!companyAdminHint(ctx.role)) {
      return (
        <main id="main">
          <PanelSayfa genis>
            <YoneticiyeAcik page={t('title')} homeHref={ctx.paths.home} />
          </PanelSayfa>
        </main>
      );
    }
    const list = await fetchMine<listOrgLegalPartiesResponse>(getListOrgLegalPartiesUrl(ctx.orgId));
    const rows = list.items.filter((p) => p.kind === 'buyer_company').map(toPartyRow);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik sag={<NewPartySheet orgId={ctx.orgId} />}>{t('title')}</PanelBaslik>
          <CompanyPartyTable orgId={ctx.orgId} rows={rows} />
          {rows.length > 0 ? <Ikincil>{t('parties.footnote')}</Ikincil> : null}
        </PanelSayfa>
      </main>
    );
  });
}
