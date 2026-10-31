'use client';

import { navLinkClass, navListClass, type NavVariant } from '@/components/shell/nav-styles';
import { Link, usePathname } from '@/i18n/navigation';

/**
 * Bölüm gezinmesi (org paneli, etkinlik yönetimi sekmeleri; WEB-010). Geçerli sayfa `aria-current="page"`, alt
 * sayfasında olunan bölüm `aria-current="true"`. Layout'ta kullanılabilsin diye yol tarayıcıda okunur.
 */
/**
 * Geçerli bölümün adresi: yalnız en uzun eşleşen öğe (genel bakış kökü her sayfanın öneki olduğu için). Gruplu
 * gezinme (yönetim paneli) de aynı kuralı kullanır.
 */
export function currentHref(pathname: string, hrefs: readonly string[]): string | undefined {
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}

/** Bağlantının `aria-current` değeri: sayfanın kendisi `page`, alt sayfasında olunan bölüm `true`. */
export function ariaCurrent(pathname: string, href: string, current: string | undefined) {
  if (href !== current) return undefined;
  return pathname === current ? 'page' : 'true';
}

/** `variant`: sekme satırı (varsayılan, sarar), yan menü (`vertical`) ya da üst çubuk (`header`; dar ekranda alt alta). */
export function PathNav({
  label,
  items,
  variant = 'tabs',
}: {
  label: string;
  items: readonly { href: string; label: string }[];
  variant?: NavVariant;
}) {
  const pathname = usePathname();
  const current = currentHref(
    pathname,
    items.map((item) => item.href),
  );
  return (
    <nav aria-label={label}>
      <ul className={navListClass[variant]}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={ariaCurrent(pathname, item.href, current)}
              className={navLinkClass}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
