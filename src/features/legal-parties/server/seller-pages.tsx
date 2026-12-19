import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import {
  getGetOrgLegalPartyUrl,
  getListOrgLegalPartiesUrl,
  type getOrgLegalPartyResponse,
  type listOrgLegalPartiesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';
import { isUuid } from '@/lib/ids';

import { DocumentUploadForm } from '../components/documents';
import { LegalPartyDetails, LegalPartyList } from '../components/legal-party-details';

/**
 * Satıcı org'un yasal bilgileri (WEB-012; kulüp ve üniversite panelleri ortak, WEB-031; alıcı şirketin fatura
 * bilgileri ayrı, WEB-013). Bileşen değil işlevdir: okumalar sayfanın `guardOrgPage`'i içinde beklenir. Satıcı yalnız
 * alacaklılarının hukuki taraflarını görür ve belge ekler (03 §5.13 k21; kariyer merkezine Go 403 döner); güncelleme
 * yetkisi yok (yalnız şirketin alıcı tarafı), değişiklik finans ekibinden.
 */

/** Yasal bilgiler (`listOrgLegalParties`): org'un alacaklılarının hukuki tarafları (03 k21). */
export async function renderSellerLegalParties(ctx: OrgContext): Promise<ReactNode> {
  const [t, list] = await Promise.all([
    getTranslations('legalParties'),
    fetchMine<listOrgLegalPartiesResponse>(getListOrgLegalPartiesUrl(ctx.orgId)),
  ]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <Ikincil>{t('intro')}</Ikincil>
        <LegalPartyList parties={list.items} href={ctx.paths.legalParty} />
      </PanelSayfa>
    </main>
  );
}

/**
 * Hukuki taraf ayrıntısı (`getOrgLegalParty`): bilgiler (Go'da maskeli vergi kimlikleri), belgeler (indirme) ve belge
 * ekleme.
 */
export async function renderSellerLegalParty(ctx: OrgContext, partyId: string): Promise<ReactNode> {
  if (!isUuid(partyId)) notFound();
  const party = await fetchMine<getOrgLegalPartyResponse>(
    getGetOrgLegalPartyUrl(ctx.orgId, partyId),
    { missing: [404] },
  );
  if (!party) notFound();
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{party.title}</PanelBaslik>
        <LegalPartyDetails orgId={ctx.orgId} party={party} canUpload />
        <DocumentUploadForm orgId={ctx.orgId} partyId={party.party_id} />
      </PanelSayfa>
    </main>
  );
}
