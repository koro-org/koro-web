import { useTranslations } from 'next-intl';

import { CipBaglanti, CipGrubu } from '@/components/koro/cip';
import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { withParam } from '@/components/koro/filter-query';
import { panelEtiketClassName, panelSecimClassName } from '@/components/koro/panel/sayfa';
import { fieldClasses } from '@/components/ui/field';
import { cn } from '@/lib/utils';

import {
  CATALOG_CATEGORIES,
  CATEGORY_PARAM,
  OFFERING_SORTS,
  PRICE_PARAM,
  SEARCH_PARAM,
  SORT_PARAM,
  UNIVERSITY_PARAM,
} from '../params';

export type OfferingFilterValues = {
  [SEARCH_PARAM]?: string;
  [CATEGORY_PARAM]?: string;
  [PRICE_PARAM]?: string;
  [UNIVERSITY_PARAM]?: string;
  [SORT_PARAM]?: string;
};

/**
 * Paket kataloğunun süzgeci (koro-design panel `paketler.html` `p4-filtre`; WEB-114): "Paket ara", kategori çipleri
 * (bağlantı; seçim hemen uygulanır), "En yüksek fiyat (KDV hariç, TL)", üniversite ve sıralama seçicileri. Bilinçli
 * GET süzgeci (sunucu bileşeni, JS'siz çalışır; `architecture.test.ts` izin listesi): değerler herkese açık katalog
 * ölçütleridir (kişisel veri yok). Fiyat kullanıcının yazdığı TL metnidir; kuruşa çeviri sunucuda `parseMoneyInput`
 * ile (istemcide tutar aritmetiği yok). JS açıkken seçiciler formu hemen gönderir; Enter arama ve fiyatı uygular.
 */
export function OfferingFilter({
  path,
  values,
  universities,
}: {
  path: string;
  values: OfferingFilterValues;
  universities: readonly { universityId: string; name: string }[];
}) {
  const t = useTranslations('purchases.catalog');
  const tCat = useTranslations('purchases.categories');
  const query = Object.fromEntries(
    Object.entries(values).filter((entry): entry is [string, string] => !!entry[1]),
  );
  return (
    <form
      key={JSON.stringify(query)}
      method="get"
      role="search"
      aria-label={t('filterLabel')}
      className="flex min-w-0 flex-col gap-4"
    >
      <FilterAutoSubmit />
      {values[CATEGORY_PARAM] ? (
        <input type="hidden" name={CATEGORY_PARAM} value={values[CATEGORY_PARAM]} />
      ) : null}
      <div className="flex max-w-90 flex-col gap-1.5">
        <label htmlFor="paket-ara" className={panelEtiketClassName}>
          {t('search')}
        </label>
        <input
          id="paket-ara"
          type="search"
          name={SEARCH_PARAM}
          defaultValue={values[SEARCH_PARAM] ?? ''}
          maxLength={100}
          placeholder={t('searchPlaceholder')}
          autoComplete="off"
          enterKeyHint="search"
          className={cn(fieldClasses.control, 'rounded-[10px]')}
        />
      </div>
      <CipGrubu label={t('categoryFilter')}>
        <CipBaglanti
          selected={!values[CATEGORY_PARAM]}
          href={{ pathname: path, query: withParam(query, CATEGORY_PARAM, undefined) }}
        >
          {t('allCategories')}
        </CipBaglanti>
        {CATALOG_CATEGORIES.map((category) => {
          const selected = values[CATEGORY_PARAM] === category;
          return (
            <CipBaglanti
              key={category}
              selected={selected}
              href={{
                pathname: path,
                query: withParam(query, CATEGORY_PARAM, selected ? undefined : category),
              }}
            >
              {tCat(category)}
            </CipBaglanti>
          );
        })}
      </CipGrubu>
      <div className="flex max-w-90 flex-col gap-1.5">
        <label htmlFor="paket-fiyat" className={panelEtiketClassName}>
          {t('priceMax')}
        </label>
        <input
          id="paket-fiyat"
          type="text"
          inputMode="decimal"
          name={PRICE_PARAM}
          defaultValue={values[PRICE_PARAM] ?? ''}
          maxLength={20}
          placeholder={t('pricePlaceholder')}
          autoComplete="off"
          className={cn(fieldClasses.control, 'rounded-[10px]')}
        />
      </div>
      <div
        role="group"
        aria-label={t('filterGroup')}
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <label htmlFor="paket-universite" className="sr-only">
          {t('university')}
        </label>
        <select
          id="paket-universite"
          name={UNIVERSITY_PARAM}
          defaultValue={values[UNIVERSITY_PARAM] ?? ''}
          data-auto-submit=""
          className={panelSecimClassName}
        >
          <option value="">{t('allUniversities')}</option>
          {universities.map((u) => (
            <option key={u.universityId} value={u.universityId}>
              {u.name}
            </option>
          ))}
        </select>
        <label htmlFor="paket-sirala" className="sr-only">
          {t('sortLabel')}
        </label>
        <select
          id="paket-sirala"
          name={SORT_PARAM}
          defaultValue={values[SORT_PARAM] ?? OFFERING_SORTS[0]}
          data-auto-submit=""
          className={panelSecimClassName}
        >
          {OFFERING_SORTS.map((value) => (
            <option key={value} value={value}>
              {t(`sorts.${value}`)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="sr-only rounded-full px-4 font-semibold focus:not-sr-only focus:min-h-9 focus:bg-secondary"
        >
          {t('searchSubmit')}
        </button>
      </div>
    </form>
  );
}
