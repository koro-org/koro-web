'use client';

import { ariaCurrent, currentHref } from '@/components/path-nav';
import { Link, usePathname } from '@/i18n/navigation';

export type SiteNavItem = {
  href: string;
  label: string;
};

/**
 * Ana menü bağlantısı (koro-design S1 `koro-ust-cubuk__menu a`): 16 px, 600; geçerli bölüm vurgu rengi (`primary`:
 * gecede lavanta), 700 ve altında 8 px limon nokta (renk tek başına anlam taşımaz; limon yalnız "seçili").
 */
export const siteNavLinkClass =
  "relative inline-flex min-h-12 items-center text-base font-semibold whitespace-nowrap text-foreground no-underline hover:text-primary aria-[current]:font-bold aria-[current]:text-primary aria-[current]:after:absolute aria-[current]:after:bottom-0.5 aria-[current]:after:left-[calc(50%-4px)] aria-[current]:after:size-2 aria-[current]:after:rounded-full aria-[current]:after:bg-koro-limon aria-[current]:after:content-['']";

/**
 * Ana sitenin üst menüsü (koro-design S1 `koro-ust-cubuk__menu`, WEB-107): oturum kapalıyken Etkinlikler · Kulüpler ·
 * Üniversiteler, açıkken Etkinlikler · Kulüpler · Biletler. Tek kopya: geniş ekranda logonun yanında, 1024 px altında
 * üst çubuğun ikinci satırında (yatay kayar; düğme arkasında menü yok). Geçerli bölüm `aria-current` (`PathNav`
 * kuralı: en uzun eşleşen öğe).
 */
export function SiteNav({ label, items }: { label: string; items: readonly SiteNavItem[] }) {
  const pathname = usePathname();
  const current = currentHref(
    pathname,
    items.map((item) => item.href),
  );
  return (
    <nav aria-label={label}>
      <ul className="-m-1.5 flex list-none gap-6 overflow-x-auto p-1.5 [scrollbar-width:none]">
        {items.map((item) => (
          <li key={item.href} className="shrink-0">
            <Link
              href={item.href}
              aria-current={ariaCurrent(pathname, item.href, current)}
              className={siteNavLinkClass}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
