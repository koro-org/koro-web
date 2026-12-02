import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { NavDisclosure } from './nav-disclosure';
import { SiteLogo } from './site-logo';

/**
 * Ana sitenin ve öğrenci alanının üst çubuğu (07 §3.1, WEB-094): logo, ana menü (`nav`, `SiteNav`), arama (`search`)
 * ve sağ uç (`end`: giriş bağlantıları ya da zil + hesap menüsü). Geniş ekranda tek satır; dar ekranda (< 768 px)
 * ilk satırda logo + arama simgesi + giriş/avatar, ana menü ikinci satırda (aynı `nav`; düğme arkasında menü yok).
 * Sayfayla birlikte kaymaz (yapışkan). Paragraf, tanıtım ya da ikinci birincil düğme yok.
 */
export function SiteTopBar({
  nav,
  search,
  end,
}: {
  nav: ReactNode;
  search?: ReactNode;
  end: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-4 md:h-16 md:flex-nowrap md:gap-x-4">
        <SiteLogo className="h-14 md:h-auto" />
        <div className="order-last -mx-3 basis-full pb-1 md:order-none md:mx-0 md:basis-auto md:pb-0">
          {nav}
        </div>
        <div className="ml-auto flex min-w-0 items-center justify-end gap-1 md:flex-1 md:gap-2">
          {search}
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
