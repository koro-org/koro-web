'use client';

import { ariaCurrent, currentHref } from '@/components/path-nav';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

export type SiteNavItem = {
  href: string;
  label: string;
  /** Dar ekranda gizli (alt çubukta zaten var: "Biletler"). */
  wide?: boolean;
};

/** Seçili öğe: yazı rengi, 600 ağırlık ve altında limon nokta (07 Ç-13; renk tek başına değil). */
export const siteNavLinkClass =
  "relative flex min-h-11 items-center rounded-md px-3 text-[15px] font-medium text-muted-foreground no-underline hover:text-foreground [&[aria-current]]:font-semibold [&[aria-current]]:text-foreground [&[aria-current]]:after:absolute [&[aria-current]]:after:bottom-1 [&[aria-current]]:after:left-1/2 [&[aria-current]]:after:size-1.5 [&[aria-current]]:after:-translate-x-1/2 [&[aria-current]]:after:rounded-full [&[aria-current]]:after:bg-koro-limon [&[aria-current]]:after:content-['']";

/**
 * Ana sitenin üst menüsü (07 §3.1, WEB-094): oturum kapalıyken Etkinlikler · Kulüpler · Üniversiteler, açıkken
 * Etkinlikler · Kulüpler · Biletler. Tek kopya: geniş ekranda logonun yanında, dar ekranda üst çubuğun ikinci satırında
 * (düğme arkasında menü yok). Geçerli bölüm `aria-current` (`PathNav` kuralı: en uzun eşleşen öğe).
 */
export function SiteNav({ label, items }: { label: string; items: readonly SiteNavItem[] }) {
  const pathname = usePathname();
  const current = currentHref(
    pathname,
    items.map((item) => item.href),
  );
  return (
    <nav aria-label={label}>
      <ul className="m-0 flex list-none items-center gap-1 p-0">
        {items.map((item) => (
          <li key={item.href} className={cn(item.wide && 'max-md:hidden')}>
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
