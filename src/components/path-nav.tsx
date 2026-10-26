'use client';

import { Link, usePathname } from '@/i18n/navigation';

/**
 * Bölüm gezinmesi (org paneli, etkinlik yönetimi sekmeleri; WEB-010). Geçerli sayfa `aria-current="page"`, alt
 * sayfasında olunan bölüm `aria-current="true"`. Layout'ta kullanılabilsin diye yol tarayıcıda okunur.
 */
export function PathNav({
  label,
  items,
}: {
  label: string;
  items: readonly { href: string; label: string }[];
}) {
  const pathname = usePathname();
  // Yalnız en uzun eşleşen öğe işaretlenir (genel bakış kökü her sayfanın öneki olduğu için).
  const current = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label}>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={
                item.href !== current ? undefined : pathname === current ? 'page' : 'true'
              }
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
