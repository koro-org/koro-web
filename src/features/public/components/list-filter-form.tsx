import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { FilterBar, type FilterField, type FilterOption } from '@/components/koro/filter-bar';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

import { SEARCH_MIN_LENGTH, SEARCH_PARAM } from '../list-filters';

export type { FilterField, FilterOption };

/**
 * Public liste filtresi (WEB-069 → WEB-097): `FilterBar`'ın eski API'si. Arama kutusu üstte, öteki alanlar "Filtreler"
 * bölmesinde (etkin alan varsa açık). Sayfalar (WEB-098/100) satır içi seçicilere, tarih çiplerine ve etkin filtre
 * çiplerine geçerken doğrudan `FilterBar`'ı kullanır; bu sarmalayıcı o zaman kalkar.
 */
export function ListFilterForm({
  path,
  searchLabel,
  query,
  queryMaxLength,
  fields,
}: {
  /** Filtresiz liste: "temizle" bağlantısının hedefi. */
  path: string;
  searchLabel: string;
  /** Adresteki geçerli arama metni. */
  query?: string;
  queryMaxLength: number;
  fields: readonly FilterField[];
}) {
  return (
    <FilterBar
      path={path}
      search={{
        name: SEARCH_PARAM,
        label: searchLabel,
        value: query,
        minLength: SEARCH_MIN_LENGTH,
        maxLength: queryMaxLength,
      }}
      more={fields}
    />
  );
}

/** Boş liste: filtre varsa "sonuç yok + temizle", yoksa "henüz yok" (`BosDurum`, 07 §4.10). */
export async function ListEmptyState({ path, filtered }: { path: string; filtered: boolean }) {
  const t = await getTranslations('public');
  if (!filtered) return <BosDurum kind="start" title={t('empty')} />;
  return (
    <BosDurum
      kind="no-results"
      title={t('filters.noResults')}
      action={
        <Link href={path} className={buttonVariants({ variant: 'outline' })}>
          {t('filters.clear')}
        </Link>
      }
    />
  );
}
