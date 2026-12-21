import { useTranslations } from 'next-intl';

import { PanelBaslik, PanelSayfa, TabloIskeleti } from '@/components/koro/panel/panel-p2';

/** İzlenenler panosu ve listesinin yükleniyor hâli (WEB-187). */
export default function Loading() {
  const t = useTranslations('koro.panelSayfa');
  return (
    <main id="main" aria-busy="true">
      <PanelSayfa genis>
        <PanelBaslik />
        <TabloIskeleti label={t('loading')} />
      </PanelSayfa>
    </main>
  );
}
