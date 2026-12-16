import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { IzgaraIskeleti } from '@/components/koro/panel/sayfa';

/** Paket kataloğunun yükleniyor hâli (WEB-114, prototip `paketler.html?durum=yukleniyor`: kart ızgarası). */
export default function Loading() {
  return (
    <main id="main" aria-busy="true">
      <PanelSayfa genis>
        <IzgaraIskeleti />
      </PanelSayfa>
    </main>
  );
}
