import { istekKimligi } from './hata';
import { PanelHata } from './panel-hata';
import { YalinKart } from './panel-p2';

/** Okunamayan bölümün yerindeki kart: "Yüklenemedi." + istek kimliği + Tekrar dene. */
export function BolumHatasi({ error }: { error: unknown }) {
  return (
    <YalinKart>
      <PanelHata istekKimligi={istekKimligi(error)} />
    </YalinKart>
  );
}
