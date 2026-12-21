import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyAdminHint } from '@/features/company/roles';
import { DocumentUploadForm } from '@/features/legal-parties/components/documents';
import { LegalPartyDetails } from '@/features/legal-parties/components/legal-party-details';
import { fetchMineVersioned } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { EditPartyForm } from '@/features/purchases/components/party-forms';
import {
  getGetOrgLegalPartyUrl,
  type getOrgLegalPartyResponse,
} from '@/lib/api/generated/endpoints/parties/parties';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('legalParty');

/**
 * Fatura bilgisi ayrıntısı (WEB-013; `getOrgLegalParty` ETag'iyle → `updateLegalParty` `If-Match`): bilgiler ve
 * belgeler (WEB-012'nin ortak bileşenleri), şirket yöneticisine düzenleme (03 k22) ve belge ekleme. Önbelleksiz;
 * VKN/MERSİS Go'nun maskesiyle.
 */
export default async function Page({ params }: OrgRouteParams<{ taraf: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { taraf } = await params;
  if (!isUuid(taraf)) notFound();
  return guardOrgPage(async () => {
    const [t, party] = await Promise.all([
      getTranslations('purchases.parties'),
      fetchMineVersioned<getOrgLegalPartyResponse>(getGetOrgLegalPartyUrl(ctx.orgId, taraf), {
        missing: [404],
      }),
    ]);
    if (!party || party.data.kind !== 'buyer_company') notFound();
    const admin = companyAdminHint(ctx.role);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik geri={{ href: ctx.paths.legalParties, label: t('back') }}>
            {party.data.title}
          </PanelBaslik>
          <LegalPartyDetails orgId={ctx.orgId} party={party.data} canUpload={admin} />
          {admin ? <EditPartyForm orgId={ctx.orgId} party={party.data} etag={party.etag} /> : null}
          {admin ? <DocumentUploadForm orgId={ctx.orgId} partyId={party.data.party_id} /> : null}
        </PanelSayfa>
      </main>
    );
  });
}
