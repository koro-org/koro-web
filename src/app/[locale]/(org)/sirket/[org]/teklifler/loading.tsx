import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { IzgaraIskeleti } from '@/components/koro/panel/sayfa';

/**
 * Paket kataloğunun yükleniyor hâli (WEB-114, prototip `paketler.html?durum=yukleniyor`: kart ızgarası); başlık ve
 * sekme şeridi bölüm kipinde (WEB-166).
 */
export default function Loading() {
  return (
    <main id="main" aria-busy="true">
      <PanelSayfa genis>
        <PanelBaslik />
        <IzgaraIskeleti />
      </PanelSayfa>
    </main>
  );
}
