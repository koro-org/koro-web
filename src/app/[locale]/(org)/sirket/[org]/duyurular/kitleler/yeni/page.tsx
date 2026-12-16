import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CreateCompanySegmentForm } from '@/features/segments/components/company-segment-forms';

export const generateMetadata = orgTitle('newSegment');

/**
 * Kitle oluştur (WEB-113; prototip P2 `kitle.html`, brief 04 §4.12): ad + altı boyut (boyut içinde "ya da", boyutlar
 * arasında "ve"; en çok 4 ölçüt) + sağda yapışkan "Tahmini kitle" kartı (sayım yalnız düğmeyle, günlük bütçe; k ≥ 10
 * eşiği ve yuvarlama Go'da). Kayıt `createSegment`; başarıda kitlenin sayfasına.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('segments.form');
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('createTitle')}</PanelBaslik>
          <CreateCompanySegmentForm orgId={ctx.orgId} />
        </PanelSayfa>
      </main>
    );
  });
}
