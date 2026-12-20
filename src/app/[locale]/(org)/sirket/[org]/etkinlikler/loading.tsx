import { useTranslations } from 'next-intl';

import { PanelBaslik, PanelSayfa, TabloIskeleti } from '@/components/koro/panel/panel-p2';

/** Takvimin yükleniyor hâli (WEB-186; tasarım §6.2 "ızgara iskeleti ya da `TabloIskeleti`"). */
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
