import { SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { chipClassName, CipBaglanti, CipGrubu, KaldirilabilirCip } from './cip';
import { DateChips } from './date-chips';
import { DATE_PARAM, type DatePreset } from './dates';
import { FilterAutoSubmit } from './filter-auto-submit';
import { compactQuery, withParam } from './filter-query';

export type FilterOption = { value: string; label: string };

/** Alan bildirimi; `value` adresteki geçerli değer (geçersiz değer okuyucuda düşer, alan boş görünür). */
export type FilterField = { name: string; label: string; value?: string } & (
  | { kind: 'text' | 'date'; maxLength?: number }
  | { kind: 'select'; options: readonly FilterOption[] }
);

/** Tek seçimli çip grubu (ör. "Ücretsiz"); seçili çip tekrar tıklanınca kalkar. */
export type FilterChipGroup = {
  name: string;
  label: string;
  value?: string;
  options: readonly FilterOption[];
};

/** Arama kutusu: üst satırda, tam genişlikte, yuvarlak (DS `koro-girdi--arama`). Görünür etiket yok, yer tutucu var. */
export type FilterSearch = {
  label: string;
  value?: string;
  maxLength: number;
  /** Go `cleanQuery` alt sınırı; tarayıcı doğrulaması (kalıcı ipucu metni yok, 07 ilke 2). */
  minLength?: number;
  /** Adres parametresi; varsayılan `ara`. */
  name?: string;
};

export const SEARCH_PARAM_DEFAULT = 'ara';
const fieldId = (name: string) => `filtre-${name}`;

function optionLabel(field: FilterField): string | undefined {
  if (!field.value) return undefined;
  if (field.kind !== 'select') return field.value;
  return field.options.find((option) => option.value === field.value)?.label;
}

/** Satır içi alan: görünür etiket yok (ekran okuyucuya `sr-only`), seçim JS açıkken hemen uygulanır. */
function InlineField({ field, all }: { field: FilterField; all: string }) {
  const control = cn(
    fieldClasses.control,
    'min-h-11 w-auto max-w-full rounded-full px-4 py-1.5 text-[15px] font-semibold',
  );
  return (
    <div className="min-w-0">
      <label htmlFor={fieldId(field.name)} className="sr-only">
        {field.label}
      </label>
      {field.kind === 'select' ? (
        <select
          id={fieldId(field.name)}
          name={field.name}
          defaultValue={field.value ?? ''}
          data-auto-submit=""
          className={control}
        >
          <option value="">{`${field.label}: ${all}`}</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={fieldId(field.name)}
          type={field.kind}
          name={field.name}
          defaultValue={field.value ?? ''}
          maxLength={field.maxLength}
          placeholder={field.label}
          autoComplete="off"
          className={control}
        />
      )}
    </div>
  );
}

/** "Filtreler" bölmesindeki alan: görünür etiketli. */
function PanelField({ field, all }: { field: FilterField; all: string }) {
  return (
    <div className={cn(fieldClasses.root, 'mb-0')}>
      <label htmlFor={fieldId(field.name)} className={fieldClasses.label}>
        {field.label}
      </label>
      {field.kind === 'select' ? (
        <select
          id={fieldId(field.name)}
          name={field.name}
          defaultValue={field.value ?? ''}
          className={fieldClasses.control}
        >
          <option value="">{all}</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={fieldId(field.name)}
          type={field.kind}
          name={field.name}
          defaultValue={field.value ?? ''}
          maxLength={field.maxLength}
          autoComplete="off"
          className={fieldClasses.control}
        />
      )}
    </div>
  );
}

/**
 * Herkese açık liste filtre çubuğu (07 §4.1 HL; WEB-097). Arama · satır içi seçiciler (Üniversite ▾, Kategori ▾) ·
 * tarih çipleri ve tek seçimli çipler · "Filtreler" bölmesi (ek alanlar) · etkin filtre çipleri ("YTÜ ×") ve
 * "Filtreleri temizle".
 *
 * Sözleşme (mimari kural, `architecture.test.ts` GET izin listesi): sunucuda da çizilen bileşen, `<form method="get">`,
 * JS'siz çalışır; durum adreste (Türkçe ad, kişisel olmayan değer); kişisel/gizli alan yok. Gönderim sayfa imlecini
 * düşürür (`sonraki` formda yok). Çipler ve "×" bağlantıdır; form gönderiminde çip değerleri gizli alanla taşınır.
 * JS açıkken satır içi seçim formu hemen gönderir (`FilterAutoSubmit`). Ek bölme etkin alan varsa açık gelir.
 */
export function FilterBar({
  path,
  label,
  search,
  fields = [],
  more = [],
  dates,
  chips = [],
  sticky = false,
  className,
}: {
  /** Filtresiz liste yolu: çip bağlantılarının ve "temizle"nin hedefi. */
  path: string;
  /** Formun erişilebilir adı; verilmezse "Listeyi filtrele". */
  label?: string;
  search?: FilterSearch;
  /** Satır içi alanlar (en çok 2–3; sektör örneği 3–4 filtre). */
  fields?: readonly FilterField[];
  /** "Filtreler" bölmesindeki ek alanlar. */
  more?: readonly FilterField[];
  /** Tarih çipleri; `value` adresteki geçerli çip. */
  dates?: { value?: DatePreset; param?: string };
  chips?: readonly FilterChipGroup[];
  /** Kaydırınca üstte kalır (`--filter-bar-top` ile üst çubuk yüksekliği verilir). */
  sticky?: boolean;
  className?: string;
}) {
  const t = useTranslations('public.filters');
  const all = t('all');
  const searchName = search?.name ?? SEARCH_PARAM_DEFAULT;
  const dateParam = dates?.param ?? DATE_PARAM;

  const query = compactQuery({
    ...(search ? { [searchName]: search.value } : {}),
    ...Object.fromEntries(fields.map((field) => [field.name, field.value])),
    ...Object.fromEntries(more.map((field) => [field.name, field.value])),
    ...(dates ? { [dateParam]: dates.value } : {}),
    ...Object.fromEntries(chips.map((group) => [group.name, group.value])),
  });
  const removable = [...fields, ...more].flatMap((field) => {
    const text = optionLabel(field);
    return text ? [{ field, text }] : [];
  });
  const moreActive = more.filter((field) => field.value).length;
  const hidden = compactQuery({
    ...(dates ? { [dateParam]: dates.value } : {}),
    ...Object.fromEntries(chips.map((group) => [group.name, group.value])),
  });
  // Temizleme ya da çip yumuşak gezinmedir: anahtar filtre değişince formu yeniden kurar, yazılmış değer kalmaz.
  const formKey = JSON.stringify(query);

  return (
    <form
      key={formKey}
      method="get"
      role="search"
      aria-label={label ?? t('label')}
      className={cn(
        'mb-6 flex min-w-0 flex-col gap-3',
        sticky && 'sticky top-[var(--filter-bar-top,0px)] z-20 bg-background py-3',
        className,
      )}
    >
      <FilterAutoSubmit />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {search ? (
          <div className="relative min-w-0 grow basis-full sm:basis-72">
            <label htmlFor={fieldId(searchName)} className="sr-only">
              {search.label}
            </label>
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id={fieldId(searchName)}
              type="search"
              name={searchName}
              defaultValue={search.value ?? ''}
              minLength={search.minLength}
              maxLength={search.maxLength}
              placeholder={search.label}
              autoComplete="off"
              enterKeyHint="search"
              className={cn(fieldClasses.control, 'max-w-none rounded-full pl-12')}
            />
          </div>
        ) : null}
        {fields.map((field) => (
          <InlineField key={field.name} field={field} all={all} />
        ))}
        <button type="submit" className={buttonVariants()}>
          {t('submit')}
        </button>
      </div>

      {dates || chips.length > 0 ? (
        <div className="flex min-w-0 flex-wrap gap-2">
          {dates ? (
            <DateChips path={path} query={query} value={dates.value} param={dateParam} />
          ) : null}
          {chips.map((group) => (
            <CipGrubu key={group.name} label={group.label}>
              {group.options.map((option) => {
                const selected = group.value === option.value;
                return (
                  <CipBaglanti
                    key={option.value}
                    selected={selected}
                    href={{
                      pathname: path,
                      query: withParam(query, group.name, selected ? undefined : option.value),
                    }}
                  >
                    {option.label}
                  </CipBaglanti>
                );
              })}
            </CipGrubu>
          ))}
        </div>
      ) : null}

      {more.length > 0 ? (
        <details open={moreActive > 0} className="min-w-0">
          <summary
            className={cn(
              chipClassName,
              'w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden',
            )}
          >
            <SlidersHorizontalIcon aria-hidden="true" className="size-4 shrink-0" />
            <span>{t('more')}</span>
            {moreActive > 0 ? (
              <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
                {moreActive}
              </span>
            ) : null}
          </summary>
          <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((field) => (
              <PanelField key={field.name} field={field} all={all} />
            ))}
          </div>
        </details>
      ) : null}

      {Object.keys(query).length > 0 ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {removable.map(({ field, text }) => (
            <KaldirilabilirCip
              key={field.name}
              label={t('remove', { label: text })}
              href={{ pathname: path, query: withParam(query, field.name, undefined) }}
            >
              {text}
            </KaldirilabilirCip>
          ))}
          <Link
            href={path}
            className="inline-flex min-h-9 items-center px-2 text-sm font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t('clear')}
          </Link>
        </div>
      ) : null}
    </form>
  );
}
