import { PanelYukleniyor } from '@/components/koro/panel/panel-yukleniyor';

/** Sipariş ayrıntısının yükleniyor hâli (WEB-113, prototip `siparis.html?durum=yukleniyor`). */
export default function Loading() {
  return <PanelYukleniyor tur="kart" />;
}
