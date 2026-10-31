/**
 * Gezinme listelerinin ortak görünümü (WEB-048): üst çubuk, yan menü, sekme ve süzgeç bağlantıları aynı kuralla
 * işaretlenir. Geçerli sayfa (`aria-current="page"`) ve içinde olunan bölüm (`aria-current="true"`) vurgulanır;
 * vurgu yalnız renk değil, kalın yazı da taşır.
 */
export type NavVariant = 'tabs' | 'vertical' | 'header';

export const navLinkClass =
  'flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium text-foreground no-underline hover:bg-accent hover:text-accent-foreground [&[aria-current]]:bg-accent [&[aria-current]]:font-semibold [&[aria-current]]:text-accent-foreground';

export const navListClass: Record<NavVariant, string> = {
  tabs: 'mb-4 flex flex-wrap gap-1 border-b pb-2',
  vertical: 'flex flex-col gap-0.5',
  header: 'flex flex-col gap-0.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-1',
};
