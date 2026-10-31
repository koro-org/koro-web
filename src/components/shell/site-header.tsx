import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';

import { NavDisclosure } from './nav-disclosure';

/**
 * Bütün kabukların üst çubuğu (WEB-048): marka (ana sayfaya), alanın ana gezinmesi (`nav`) ve sağ uçtaki parçalar
 * (`end`: alan değiştirici, oturum, giriş bağlantıları). Dar ekranda (< 1024 px) `nav` + `end` "Menü" düğmesinin
 * arkasında alt alta; geniş ekranda tek satır. İkisi de yoksa yalnız marka (kimlik sayfaları).
 */
export async function SiteHeader({ nav, end }: { nav?: ReactNode; end?: ReactNode }) {
  const t = await getTranslations();
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <Link
          href="/"
          className="mr-auto flex min-h-11 items-center text-lg font-bold tracking-tight text-foreground no-underline"
        >
          {t('common.appName')}
        </Link>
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
