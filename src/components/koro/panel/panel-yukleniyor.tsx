import { getTranslations } from 'next-intl/server';

import { KartIskeletleri, PanelSayfa, TabloIskeleti } from './panel-p2';

/**
 * Panel sayfasının yükleniyor hâli (`loading.tsx`; prototip `durum=yukleniyor`): tablo sayfasında tablo iskeleti,
 * kart sayfasında kart iskeletleri. Dönen gösterge yok; tek canlı üç ses.
 */
export async function PanelYukleniyor({ tur }: { tur: 'tablo' | 'kart' }) {
  const t = await getTranslations('errorPages');
  return (
    <main id="main" aria-busy="true">
      <PanelSayfa genis={tur === 'tablo'}>
        {tur === 'tablo' ? (
          <TabloIskeleti label={t('loading')} />
        ) : (
          <KartIskeletleri adet={2} label={t('loading')} />
        )}
      </PanelSayfa>
    </main>
  );
}
