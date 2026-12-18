import type { ReactNode } from 'react';

import { SayfaBasligi } from '@/features/me/components/site-page';

import { SettingsMenu } from './settings-menu';

/**
 * Ayarlar sayfa kabuğu (koro-design `koro-ayar-duzen` + `koro-ayar-govde`, WEB-111): başlık (bölümün adı), solda
 * 240 px alt menü, sağda en çok 720 px içerik (kartlar alt alta). Dar ekranda menü başlığın altında yatay şerit.
 */
export function SettingsPage({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <main id="main">
      {/* `koro-form-sayfa__baslik`: öteki sayfalardan 16 px yukarıda. */}
      <SayfaBasligi className="-mt-4">{title}</SayfaBasligi>
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
        <SettingsMenu />
        <div className="flex max-w-[720px] min-w-0 flex-col gap-5 [&>*]:mb-0">{children}</div>
      </div>
    </main>
  );
}
