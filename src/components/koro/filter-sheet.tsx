import { ChevronDownIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { FilterAutoSubmit } from './filter-auto-submit';
import type { FilterField } from './filter-bar';
import { KoroSheet, KoroSheetClose, KoroSheetContent, KoroSheetTrigger } from './koro-sheet';

const SCOPE = 'filtre-pencere';
const FORM_ID = 'filtre-pencere-formu';
const filterFieldId = (name: string, scope: string) => `${scope}-${name}`;

/**
 * Görünür etiketli süzgeç alanı (S1 `koro-alan`); seçici `koro-secim-kutu`, biçim radyo grubu. Pencerede (`form`:
 * pencerenin formu) ve filtre çubuğunun JS'siz "Filtreler" bölmesinde (`form` yok: ana form) kullanılır; `scope`
 * kimlikleri ayırır.
 */
export function FilterPanelField({
  field,
  all,
  scope,
  form,
}: {
  field: FilterField;
  all: string;
  scope: string;
  form?: string;
}) {
  const id = filterFieldId(field.name, scope);
  if (field.kind === 'select' && field.radio) {
    return (
      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
        <legend className="mb-1 p-0 text-[15px] font-semibold">{field.label}</legend>
        {field.options.map((option) => (
          <label key={option.value} className={cn(fieldClasses.choice, 'items-center')}>
            <input
              type="radio"
              form={form}
              name={field.name}
              value={option.value}
              defaultChecked={field.value === option.value}
              className={cn(fieldClasses.choiceInput, 'mt-0')}
            />
            <span className="text-base">{option.label}</span>
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-semibold">
        {field.label}
      </label>
      {field.kind === 'select' ? (
        <div className="relative">
          <select
            id={id}
            form={form}
            name={field.name}
            defaultValue={field.value ?? ''}
            className={cn(fieldClasses.control, 'max-w-none appearance-none pr-11')}
          >
            <option value="">{field.allLabel ?? all}</option>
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
        </div>
      ) : (
        <input
          id={id}
          form={form}
          type={field.kind}
          name={field.name}
          defaultValue={field.value ?? ''}
          maxLength={field.maxLength}
          autoComplete="off"
          className={cn(fieldClasses.control, 'max-w-none')}
        />
      )}
    </div>
  );
}

/**
 * "Filtre (n)" düğmesi ve penceresi (koro-design S1 `#filtre-sheet`, `KoroSheet`): bütün alanlar görünür etiketle,
 * altta "Filtreleri temizle" (filtresiz liste) ve "Sonuçları göster" (gönder; sonuç sayısı yok: liste uçları toplam
 * döndürmez). Pencerenin kendi GET formu vardır (`FORM_ID`; içerik `<body>`'ye taşındığından alanlar `form`
 * özniteliğiyle bağlanır); aramanın, tarih çipinin ve düzenlenmeyen süzgeçlerin değeri gizli alanla taşınır (`keep`); ana kutuda yazılmış
 * ama gönderilmemiş arama metni gönderimde onun yerini alır (`draft`).
 * Sunucu bileşeni; JS'siz düğme pencere açmaz: `FilterBar` onu gizler, alanları "Filtreler" bölmesinde gösterir.
 */
export function FilterSheet({
  path,
  dateParam,
  fields,
  active,
  keep,
  draft,
}: {
  path: string;
  dateParam: string;
  /** Ana formdaki arama kutusu: yazılmış ama gönderilmemiş metin pencerenin gönderimine girer (WEB-181, E7). */
  draft?: { name: string; inputId: string };
  fields: readonly FilterField[];
  /** Değeri olan alan sayısı: "Filtre (2)". */
  active: number;
  /** Pencerede düzenlenmeyen, gönderimde korunan değerler. */
  keep: Record<string, string>;
}) {
  const t = useTranslations('public.filters');
  return (
    <KoroSheet>
      <KoroSheetTrigger asChild>
        <button
          type="button"
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'min-h-12')}
        >
          <SlidersHorizontalIcon aria-hidden="true" />
          {active > 0 ? t('sheetCount', { count: active }) : t('sheet')}
        </button>
      </KoroSheetTrigger>
      <KoroSheetContent
        title={t('sheet')}
        actions={
          <>
            <KoroSheetClose asChild>
              <Link href={path} className={buttonVariants({ variant: 'secondary' })}>
                {t('clear')}
              </Link>
            </KoroSheetClose>
            <button type="submit" form={FORM_ID} className={buttonVariants()}>
              {t('showResults')}
            </button>
          </>
        }
      >
        <form id={FORM_ID} method="get" aria-label={t('sheet')} className="contents">
          <FilterAutoSubmit dateParam={dateParam} draft={draft} />
          {Object.entries(keep).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
        </form>
        {fields.map((field) => (
          <FilterPanelField
            key={field.name}
            field={field}
            all={t('all')}
            scope={SCOPE}
            form={FORM_ID}
          />
        ))}
      </KoroSheetContent>
    </KoroSheet>
  );
}
