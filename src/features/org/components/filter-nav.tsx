import { CipBaglanti } from '@/components/koro/cip';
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
  chips = false,
}: {
  label: string;
  /** Ana sekmenin altında, geçerli süzgeçler korunarak seçilebilen ikincil seçenekler. */
  chips?: boolean;
  path: string;
  name: string;
  current?: string;
  query?: Readonly<Record<string, string | undefined>>;
  options: readonly { value?: string; label: string }[];
}) {
  return (
    <nav aria-label={label} className={chips ? 'mb-4' : undefined}>
      <ul className={chips ? 'm-0 flex list-none flex-wrap gap-2 p-0' : navListClass.tabs}>
        {options.map(({ value, label }) => {
          const href = { pathname: path, query: filterQuery(query, name, value) };
          const selected = value === current;
          return (
            <li key={value ?? ''} className={chips ? 'max-w-full' : undefined}>
              {chips ? (
                <CipBaglanti
                  href={href}
                  selected={selected}
                  aria-current={selected ? 'page' : undefined}
                  className="whitespace-normal"
                >
                  {label}
                </CipBaglanti>
              ) : (
                <Link
                  href={href}
                  aria-current={selected ? 'page' : undefined}
                  className={navLinkClass}
                >
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
