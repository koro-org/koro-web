import { PanelYukleniyor } from '@/components/koro/panel/panel-yukleniyor';

/** Duyuru yaz'ın yükleniyor hâli (WEB-114, prototip `durum=yukleniyor`): kart iskeletleri. */
export default function Loading() {
  return <PanelYukleniyor tur="kart" />;
}
