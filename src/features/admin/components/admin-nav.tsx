'use client';

import { useId } from 'react';

import { ariaCurrent, currentHref } from '@/components/path-nav';
import { Link, usePathname } from '@/i18n/navigation';

/**
 * Yönetim panelinin bölümlü gezinmesi (WEB-015): her bölüm başlığıyla ayrı liste; geçerli sayfa `aria-current="page"`,
 * alt sayfasında olunan bölüm `aria-current="true"` (`PathNav` ile aynı kural, bütün öğeler üzerinden). Yol tarayıcıda
 * okunur (layout'ta kullanılır). Öğeler sunucuda rol ipucuna göre süzülmüş gelir (`adminNavGroups`).
 */
export type AdminNavView = { key: string; label: string; items: { href: string; label: string }[] };

export function AdminNav({ label, groups }: { label: string; groups: readonly AdminNavView[] }) {
  const pathname = usePathname();
  const baseId = useId();
  const current = currentHref(
    pathname,
    groups.flatMap((g) => g.items.map((i) => i.href)),
  );
  return (
    <nav aria-label={label}>
      <ul>
        {groups.map((group) => (
          <li key={group.key}>
            <p id={`${baseId}-${group.key}`}>{group.label}</p>
            <ul aria-labelledby={`${baseId}-${group.key}`}>
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} aria-current={ariaCurrent(pathname, item.href, current)}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}
