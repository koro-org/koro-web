import { navLinkClass, navListClass } from '@/components/shell/nav-styles';
import { Link } from '@/i18n/navigation';

import { filterQuery } from '../list';

/**
 * Liste süzgeci bağlantıları (durum, rol …): her seçenek aynı sayfaya süzgeçli bağlantı; seçili olan
 * `aria-current="page"`. Diğer süzgeçler (`query`) korunur.
 */
export function FilterNav({
  label,
  path,
  name,
  current,
  query = {},
  options,
}: {
  label: string;
  path: string;
  name: string;
  current?: string;
  query?: Readonly<Record<string, string | undefined>>;
  options: readonly { value?: string; label: string }[];
}) {
  return (
    <nav aria-label={label}>
      <ul className={navListClass.tabs}>
        {options.map((option) => (
          <li key={option.value ?? ''}>
            <Link
              href={{ pathname: path, query: filterQuery(query, name, option.value) }}
              aria-current={option.value === current ? 'page' : undefined}
              className={navLinkClass}
            >
              {option.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
