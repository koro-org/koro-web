import { PanelYukleniyor } from '@/components/koro/panel/panel-yukleniyor';

/** Öğrenci profilinin yükleniyor hâli (WEB-114, prototip `durum=yukleniyor`). */
export default function Loading() {
  return <PanelYukleniyor tur="kart" />;
}
