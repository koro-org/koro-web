'use client';

import { useId } from 'react';

import { ariaCurrent, currentHref } from '@/components/path-nav';
import { navLinkClass, navListClass } from '@/components/shell/nav-styles';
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
      <ul className="flex flex-col gap-4">
        {groups.map((group) => (
          <li key={group.key}>
            <p
              id={`${baseId}-${group.key}`}
              className="mb-1 px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            >
              {group.label}
            </p>
            <ul aria-labelledby={`${baseId}-${group.key}`} className={navListClass.vertical}>
              {group.items.map((item) => (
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
          </li>
        ))}
      </ul>
    </nav>
  );
}
