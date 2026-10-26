import { notFound } from 'next/navigation';

import { DocumentUploadForm } from '@/features/legal-parties/components/documents';
import { LegalPartyDetails } from '@/features/legal-parties/components/legal-party-details';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetOrgLegalPartyUrl,
  type getOrgLegalPartyResponse,
} from '@/lib/api/generated/endpoints/parties/parties';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('legalParty');

/**
 * Hukuki taraf ayrıntısı (`getOrgLegalParty`; WEB-012): bilgiler (Go'da maskeli vergi kimlikleri), belgeler (indirme)
 * ve belge ekleme. Kulübün güncelleme yetkisi yok (03 §5.13: yalnız şirketin alıcı tarafı); değişiklik finans ekibinden.
 */
export default async function Page({ params }: OrgRouteParams<{ taraf: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { taraf } = await params;
  if (!isUuid(taraf)) notFound();
  return guardOrgPage(async () => {
    const party = await fetchMine<getOrgLegalPartyResponse>(
      getGetOrgLegalPartyUrl(ctx.orgId, taraf),
      { missing: [404] },
    );
    if (!party) notFound();
    return (
      <main id="main">
        <h1>{party.title}</h1>
        <LegalPartyDetails orgId={ctx.orgId} party={party} />
        <DocumentUploadForm orgId={ctx.orgId} partyId={party.party_id} />
      </main>
    );
  });
}
