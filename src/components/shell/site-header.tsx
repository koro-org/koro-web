import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { NavDisclosure } from './nav-disclosure';
import { SiteLogo } from './site-logo';

/**
 * Ana sitenin vitrin bölümünün (hero) işareti (`data-koro-vitrin`). Bu öznitelikli öğe sayfadaysa geniş ekranda üst
 * çubuğun arama kutusu gizlenir, yerine arama düğmesi çıkar (koro-design S1 `yon-s1.css`: "ana sayfada arama
 * vitrinde"). WEB-109 ana sayfanın vitrinine verir.
 */
export const VITRIN_ATTRIBUTE = 'data-koro-vitrin';

/**
 * Ana sitenin ve öğrenci alanının üst çubuğu (koro-design S1 `koro-ust-cubuk`, WEB-107): logo, ana menü (`nav`,
 * `SiteNav`), oturumsuzken geniş ekranda arama kutusu (`search`, `SiteSearch`) ve sağ uç (`end`: arama düğmesi +
 * Giriş yap / Kayıt ol ya da arama + zil + hesap menüsü). 1024 px altında iki satır: üstte logo ve sağ uç, altta ana
 * menü (yatay kayar; düğme arkasında menü yok). Yapışkan; yüksekliği `--ust-cubuk-yukseklik` (93 / 1024 üstü 73 px).
 */
export function SiteTopBar({
  nav,
  search,
  end,
  signedIn = false,
}: {
  nav: ReactNode;
  search?: ReactNode;
  end: ReactNode;
  /** Oturumlu çubukta arama kutusu yok; sağ uç geniş ekranda sağa yaslanır. */
  signedIn?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background text-foreground">
      <div className="flex min-h-16 koro-kap flex-wrap items-center gap-x-6 lg:min-h-18 lg:flex-nowrap">
        <SiteLogo className="mr-auto lg:mr-4" />
        <div className="order-3 min-w-0 basis-full lg:order-none lg:basis-auto">{nav}</div>
        {search}
        <div
          className={cn(
            'flex items-center gap-2',
            signedIn ? 'lg:ml-auto' : 'lg:[body:has([data-koro-vitrin])_&]:ml-auto',
          )}
        >
          {end}
        </div>
      </div>
    </header>
  );
}

/**
 * Panel kabuklarının üst çubuğu (WEB-048; `SignedInShell`: kurum panelleri ve yönetim). WEB-095/096 panel kabuğu
 * (`PanelShell`) gelince kalkar. Logo, panel gezinmesi (`nav`) ve sağ uç (`end`: hesap menüsü). Dar ekranda
 * (< 1024 px) `nav` + `end` "Menü" düğmesinin arkasında alt alta; geniş ekranda tek satır. İkisi de yoksa yalnız logo.
 */
export async function SiteHeader({ nav, end }: { nav?: ReactNode; end?: ReactNode }) {
  const t = await getTranslations();
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <SiteLogo className="mr-auto" />
        {nav || end ? (
          <NavDisclosure
            label={t('shell.menu')}
            breakpoint="lg"
            className="contents"
            panelClassName="w-full basis-full border-t pt-2 pb-3 lg:w-auto lg:flex-1 lg:basis-auto lg:border-0 lg:p-0"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {nav}
              {end ? (
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
                  {end}
                </div>
              ) : null}
            </div>
          </NavDisclosure>
        ) : null}
      </div>
    </header>
  );
}
