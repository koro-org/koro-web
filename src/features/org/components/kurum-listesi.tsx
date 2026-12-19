import type { ReactNode } from 'react';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';

/**
 * Kulüp ve üniversitenin süzgeçli listeleri. P2'de satırlar arası boşluğu PanelSayfa verir.
 * FilterNav'ın sekme altı boşluğunu yalnız bu listelerde sıfırla, diğer panellerin gezinmesine dokunma.
 */
export function KurumListeSayfasi({ children }: { children: ReactNode }) {
  return (
    <main id="main">
      <PanelSayfa genis className="[&>nav>ul]:mb-0">
        {children}
      </PanelSayfa>
    </main>
  );
}
