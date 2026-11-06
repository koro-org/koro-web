import 'server-only';

import { unstable_rethrow } from 'next/navigation';

import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';

import type { FilterOption } from './components/list-filter-form';

/** Üniversite süzgecinin seçenekleri; katalog okunamazsa alan düşer, liste yine açılır. */
export async function universityFilterOptions(locale: Locale): Promise<FilterOption[]> {
  try {
    const catalog = await loadUniversityCatalog(locale);
    return catalog.map((u) => ({ value: u.universityId, label: u.name }));
  } catch (err) {
    unstable_rethrow(err);
    return [];
  }
}
