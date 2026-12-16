import { PanelYukleniyor } from '@/components/koro/panel/panel-yukleniyor';

/** Mesajların yükleniyor hâli (WEB-114, prototip `durum=yukleniyor`). */
export default function Loading() {
  return <PanelYukleniyor tur="kart" />;
}
