import { getTranslations } from 'next-intl/server';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyTitle } from '@/features/company/metadata';
import { loadCompanyMessages } from '@/features/conversations/components/company-messages';
import { type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';

export const generateMetadata = companyTitle('conversations');

/**
 * Şirketin konuşmaları (WEB-047, BE-162; `listOrgConversations`, işe alım + yönetici → WEB-114 koro-design
 * `mesajlar.html`): solda "Açık | Kapalı" listesi (varsayılan açık), sağda konuşma seçilene kadar kısa yönlendirme
 * (tek sütunlu dar ekranda yok).
 * Konuşmalar öğrencilerin kabul ettiği iletişim taleplerinden doğar. Önbelleksiz; mesaj metni kişisel veridir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardCompanyStudentPage(ctx.org, async () => {
    const raw = (await searchParams)[STATUS_PARAM];
    const status = raw === 'closed' ? 'closed' : 'open';
    const t = await getTranslations('conversations');
    const view = await loadCompanyMessages(
      ctx,
      status,
      <p className="m-0 hidden rounded-2xl px-6 py-8 text-center text-muted-foreground ring-1 ring-border ring-inset lg:block">
        {t('list.choose')}
      </p>,
    );
    return (
      <main id="main">
        <PanelSayfa genis>{view}</PanelSayfa>
      </main>
    );
  });
}
