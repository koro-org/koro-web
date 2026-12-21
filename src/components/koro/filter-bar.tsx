import { ChevronDownIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { fieldClasses } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import {
  aramaGirdisiClass,
  aramaGonderClass,
  aramaHedefiProps,
  aramaSimgesiClass,
} from './arama-alani';
import { AramaHedefi } from './arama-odagi';
import { AramaTaslagi } from './arama-taslagi';
import { CipBaglanti, CipGrubu, KaldirilabilirCip } from './cip';
import { DateChips } from './date-chips';
import { DATE_PARAM, type DatePreset } from './dates';
import { FilterAutoSubmit } from './filter-auto-submit';
import { FilterChipRow } from './filter-chip-row';
import { compactQuery, withParam } from './filter-query';
import { FilterPanelField, FilterSheet } from './filter-sheet';

export type FilterOption = { value: string; label: string };

/**
 * Alan bildirimi; `value` adresteki geçerli değer (geçersiz değer okuyucuda düşer, alan boş görünür). `allLabel`:
 * seçicinin boş seçeneği ("Tüm üniversiteler"); verilmezse "Üniversite: Tümü". `radio`: "Filtre" penceresinde radyo
 * grubu (S1 "Biçim"). `hidden`: düzenlenmez, yalnız adreste korunur ve kaldırılabilir çipte görünür (başka sayfanın
 * bağlantısıyla gelen süzgeç).
 */
export type FilterField = {
  name: string;
  label: string;
  value?: string;
  allLabel?: string;
  hidden?: boolean;
} & (
  | { kind: 'text' | 'date'; maxLength?: number }
  | { kind: 'select'; options: readonly FilterOption[]; radio?: boolean }
);

/** Tek seçimli çip grubu (ör. "Ücretsiz"); seçili çip tekrar tıklanınca kalkar. */
export type FilterChipGroup = {
  name: string;
  label: string;
  value?: string;
  options: readonly FilterOption[];
};

/** Arama kutusu: yuvarlak (DS `koro-girdi--arama`). Görünür etiket yok, yer tutucu var. */
export type FilterSearch = {
  label: string;
  /** Yer tutucu; verilmezse `label`. */
  placeholder?: string;
  value?: string;
  maxLength: number;
  /** Go `cleanQuery` alt sınırı; tarayıcı doğrulaması (kalıcı ipucu metni yok, 07 ilke 2). */
  minLength?: number;
  /** Adres parametresi; varsayılan `ara`. */
  name?: string;
};

export const SEARCH_PARAM_DEFAULT = 'ara';
export const filterFieldId = (name: string, scope = 'filtre') => `${scope}-${name}`;

export function optionLabel(field: FilterField): string | undefined {
  if (!field.value) return undefined;
  if (field.kind !== 'select') return field.value;
  return field.options.find((option) => option.value === field.value)?.label;
}

/** Satır içi alan (S1 `koro-fb__secimler`): görünür etiket yok, hap seçici; JS açıkken seçim hemen uygulanır. */
function InlineField({ field, all }: { field: FilterField; all: string }) {
  const control = cn(
    fieldClasses.control,
    'min-h-12 w-full max-w-none rounded-full py-1.5 pr-11 pl-4.5 text-[15px] font-semibold',
  );
  return (
    <div className="relative min-w-0">
      <label htmlFor={filterFieldId(field.name)} className="sr-only">
        {field.label}
      </label>
      {field.kind === 'select' ? (
        <>
          <select
            id={filterFieldId(field.name)}
            name={field.name}
            defaultValue={field.value ?? ''}
            data-auto-submit=""
            className={cn(control, 'appearance-none')}
          >
            <option value="">{field.allLabel ?? `${field.label}: ${all}`}</option>
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-4 size-4.5 -translate-y-1/2"
          />
        </>
      ) : (
        <input
          id={filterFieldId(field.name)}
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

/**
 * Herkese açık liste filtre çubuğu (koro-design S1 `koro-fb`; WEB-097 → WEB-109). Üst satır: arama (büyüteç süs;
 * `arama-alani.ts`) · satır içi seçiciler (768 px altında yok; 768–1023'te yalnız ilki) · "Filtre (n)" (bütün alanların
 * penceresi, `FilterSheet`). Altında tarih çipleri ve tek seçimli çipler; çubuğun altında etkin filtre çipleri ("YTÜ ×")
 * ve "Filtreleri temizle". `sticky`: üst çubuğun altına yapışan, kenardan kenara bant.
 *
 * Sözleşme (mimari kural, `architecture.test.ts` GET izin listesi): sunucuda çizilen bileşen, `<form method="get">`,
 * JS'siz çalışır; durum adreste (Türkçe ad, kişisel olmayan değer); kişisel/gizli alan yok. Gönderim sayfa imlecini
 * düşürür. Çipler ve "×" bağlantıdır. JS açıkken satır içi seçim formu hemen gönderir (`FilterAutoSubmit`).
 *
 * JS'siz yedek (`globals.css`, `scripting` ortam sorgusu): pencere JS ister; JS kapalıyken "Filtre" düğmesi gizlenir,
 * satır içi seçiciler her genişlikte görünür, pencere alanları ana formun içindeki "Filtreler" bölmesinde
 * (`<details>`) düzenlenir. JS açıkken bölme gizlidir, alanları adresteki değeri ana form gönderiminde taşır (gizli
 * alan yerine; aynı ad iki kez gitmesin). Düzenlenmeyen alanlar (`hidden`), tarih ve çip gizli alanla taşınır.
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
  /** Satır içi alanlar (en çok 2). Pencerede de yer alır. */
  fields?: readonly FilterField[];
  /** Yalnız penceredeki ek alanlar. */
  more?: readonly FilterField[];
  /** Tarih çipleri; `value` adresteki geçerli çip. `all`: başta "Tümü" çipi; `presets` sırası. */
  dates?: { value?: DatePreset; param?: string; all?: boolean; presets?: readonly DatePreset[] };
  chips?: readonly FilterChipGroup[];
  /** Kaydırınca üst çubuğun altında kalır (S1 `koro-filtre-cubugu`). */
  sticky?: boolean;
  className?: string;
}) {
  const t = useTranslations('public.filters');
  const format = useFormatter();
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
  const sheetFields = [...fields, ...more].filter((field) => !field.hidden);
  // Tümü ve hızlı tarih bağlantıları yalnız tarih alanlarını sıfırlar.
  const dateFields = sheetFields.filter((field) => field.kind === 'date');
  const dateQuery = { ...query };
  for (const field of dateFields) delete dateQuery[field.name];
  const selectedDates = dateFields.filter((field) => field.value);
  const removable = [...fields, ...more].flatMap((field) => {
    const label = optionLabel(field);
    if (!label) return [];
    if (dates && field.kind === 'date') {
      const [from, to] = selectedDates;
      if (field !== from) return [];
      const options = { dateStyle: 'long', timeZone: 'UTC' } as const;
      const text = to?.value
        ? format.dateTimeRange(new Date(label), new Date(to.value), options)
        : `${field.label} · ${format.dateTime(new Date(label), options)}`;
      return [{ field, text, removeQuery: dateQuery }];
    }
    return [{ field, text: label, removeQuery: withParam(query, field.name, undefined) }];
  });
  // Tarih aralığının iki ucu birlikte seçilir ve tek çiple kaldırılır.
  const active = dates
    ? removable.length
    : [...fields, ...more].filter((field) => field.value).length;
  const fallback = more.filter((field) => !field.hidden);
  // JS'siz bölmede olmayan değerler gizli alanla taşınır: düzenlenmeyen süzgeç, tarih çipi, tek seçimli çip.
  const hidden = compactQuery({
    ...Object.fromEntries(
      more.filter((field) => field.hidden).map((field) => [field.name, field.value]),
    ),
    ...(dates ? { [dateParam]: dates.value } : {}),
    ...Object.fromEntries(chips.map((group) => [group.name, group.value])),
  });
  // Temizleme ya da çip yumuşak gezinmedir: anahtar filtre değişince formu yeniden kurar, yazılmış değer kalmaz.
  const formKey = JSON.stringify(query);
  const inline = fields.slice(0, 2);
  const searchId = filterFieldId(searchName);
  const selectedId = `${searchId}-secili`;
  const draft = search ? { name: searchName, inputId: searchId } : undefined;

  return (
    <>
      <form
        key={formKey}
        method="get"
        role="search"
        aria-label={label ?? t('label')}
        data-slot="filter-bar"
        className={cn(
          'mb-6 flex min-w-0 flex-col gap-2 py-3 lg:flex-row lg:items-center lg:gap-6',
          sticky &&
            // Kenardan kenara bant (S1 `koro-filtre-cubugu`): zemin ve alt çizgi `border-image` taşmasıyla pencere
            // genişliğine uzar (mürekkep taşması; yatay kaydırma açmaz).
            'sticky top-(--ust-cubuk-yukseklik) z-20 -mx-(--kenar) bg-background px-(--kenar) [border-image:linear-gradient(to_top,var(--border)_1px,var(--background)_1px)_fill_0//0_100vmax]',
          className,
        )}
      >
        <FilterAutoSubmit dateParam={dateParam} />
        {search ? (
          <AramaTaslagi name={searchName} inputId={searchId} selected={selectedId} />
        ) : null}
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div
          className={cn(
            'min-w-0 items-center gap-2 lg:flex-1',
            search ? 'grid grid-cols-[minmax(0,1fr)_auto]' : 'flex',
            inline.length > 0 &&
              (search
                ? 'md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_auto] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.9fr)_auto]'
                : // Aramasız çubukta (Çekimler) "Filtre" düğmesi boş sütuna yayılmasın.
                  'md:grid md:grid-cols-[minmax(0,30rem)_auto] md:justify-start'),
          )}
        >
          {search ? (
            <div className="relative min-w-0">
              <label htmlFor={searchId} className="sr-only">
                {search.label}
              </label>
              <SearchIcon aria-hidden="true" className={cn(aramaSimgesiClass, 'left-4')} />
              <AramaHedefi />
              <input
                id={searchId}
                {...aramaHedefiProps}
                type="search"
                name={searchName}
                defaultValue={search.value ?? ''}
                minLength={search.minLength}
                maxLength={search.maxLength}
                placeholder={search.placeholder ?? search.label}
                autoComplete="off"
                enterKeyHint="search"
                className={cn(
                  fieldClasses.control,
                  'min-h-12 max-w-none rounded-full pl-12',
                  aramaGirdisiClass,
                )}
              />
              <button type="submit" className={aramaGonderClass}>
                {t('submit')}
              </button>
            </div>
          ) : null}
          {inline.length > 0 ? (
            <div
              data-slot="filter-bar-inline"
              className="hidden min-w-0 gap-2 md:grid md:grid-cols-1 md:max-lg:[&>*:nth-child(2)]:hidden lg:grid-cols-2"
            >
              {inline.map((field) => (
                <InlineField key={field.name} field={field} all={all} />
              ))}
            </div>
          ) : null}
          {sheetFields.length > 0 ? (
            <FilterSheet
              path={path}
              dateParam={dateParam}
              fields={sheetFields}
              active={active}
              draft={draft}
              keep={compactQuery({
                ...(search ? { [searchName]: search.value } : {}),
                ...(dates ? { [dateParam]: dates.value } : {}),
                ...Object.fromEntries(chips.map((group) => [group.name, group.value])),
                ...Object.fromEntries(
                  [...fields, ...more]
                    .filter((field) => field.hidden)
                    .map((field) => [field.name, field.value]),
                ),
              })}
            />
          ) : (
            <button type="submit" className="sr-only focus-visible:not-sr-only">
              {t('submit')}
            </button>
          )}
        </div>

        {fallback.length > 0 ? (
          <details
            data-slot="filter-bar-fallback"
            open={fallback.some((field) => field.value)}
            className="min-w-0"
          >
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full px-1 text-[15px] font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <SlidersHorizontalIcon aria-hidden="true" className="size-4 shrink-0" />
              <span>{t('more')}</span>
            </summary>
            <div className="mt-3 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fallback.map((field) => (
                <FilterPanelField key={field.name} field={field} all={all} scope="filtre" />
              ))}
            </div>
          </details>
        ) : null}

        {dates || chips.length > 0 ? (
          <FilterChipRow>
            {dates ? (
              <DateChips
                path={path}
                query={dateQuery}
                custom={selectedDates.length > 0}
                value={dates.value}
                param={dateParam}
                all={dates.all}
                {...(dates.presets ? { presets: dates.presets } : {})}
                className="flex-nowrap gap-2.5"
              />
            ) : null}
            {chips.map((group) => (
              <CipGrubu key={group.name} label={group.label} className="flex-nowrap gap-2.5">
                {group.options.map((option) => {
                  const selected = group.value === option.value;
                  return (
                    <CipBaglanti
                      key={option.value}
                      selected={selected}
                      className="shrink-0"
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
          </FilterChipRow>
        ) : null}
      </form>

      {Object.keys(query).length > 0 ? (
        <div className="mb-6 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <ul
            id={selectedId}
            aria-label={t('selected')}
            className="m-0 flex list-none flex-wrap gap-2 p-0"
          >
            {removable.map(({ field, text, removeQuery }) => (
              <li key={field.name}>
                <KaldirilabilirCip
                  className="min-h-11 border-primary bg-primary px-4 text-[15px] text-primary-foreground hover:bg-primary/90"
                  label={t('remove', { label: text })}
                  href={{ pathname: path, query: removeQuery }}
                >
                  {text}
                </KaldirilabilirCip>
              </li>
            ))}
          </ul>
          <Link
            href={path}
            className="inline-flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-foreground underline underline-offset-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('clear')}
          </Link>
        </div>
      ) : null}
    </>
  );
}
