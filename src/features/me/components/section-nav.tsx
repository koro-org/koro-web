import { navLinkClass, navListClass } from '@/components/shell/nav-styles';
import { Link } from '@/i18n/navigation';

/** Bölüm içi sekmeler (ör. Kayıtlarım · Kulüplerimin etkinlikleri). Geçerli sayfa `aria-current="page"`. */
export function SectionNav({
  label,
  items,
  current,
}: {
  label: string;
  items: readonly { href: string; label: string }[];
  current: string;
}) {
  return (
    <nav aria-label={label}>
      <ul className={navListClass.tabs}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.href === current ? 'page' : undefined}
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
