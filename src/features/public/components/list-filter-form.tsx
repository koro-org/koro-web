import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { fieldClasses, FieldHint } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { SEARCH_MIN_LENGTH, SEARCH_PARAM } from '../list-filters';

export type FilterOption = { value: string; label: string };

/** Alan bildirimi; `value` adresteki geçerli değer (geçersiz değer okuyucuda düşer, alan boş görünür). */
export type FilterField = { name: string; label: string; value?: string } & (
  | { kind: 'text' | 'date'; maxLength?: number }
  | { kind: 'select'; options: readonly FilterOption[] }
);

const fieldId = (name: string) => `list-filter-${name}`;

async function Field({ field }: { field: FilterField }) {
  const t = await getTranslations('public.filters');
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
          <option value="">{t('all')}</option>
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
 * Public liste süzgeci (WEB-069): sunucu bileşeni, `method="get"`; JS kapalıyken de çalışır, gönderim imleci düşürür
 * (`sonraki` formda yok, yeni süzgeç ilk sayfadan başlar). Arama kutusu her zaman görünür; öteki alanlar dar ekranda
 * sonuçları aşağı itmesin diye `<details>` içinde, etkin alan varsa açık. Değerler kişisel değildir.
 */
export async function ListFilterForm({
  path,
  searchLabel,
  query,
  queryMaxLength,
  fields,
}: {
  /** Süzgeçsiz liste: "temizle" bağlantısının hedefi. */
  path: string;
  searchLabel: string;
  /** Adresteki geçerli arama metni. */
  query?: string;
  queryMaxLength: number;
  fields: readonly FilterField[];
}) {
  const t = await getTranslations('public.filters');
  const hintId = `${fieldId(SEARCH_PARAM)}-hint`;
  const values = fields.map((field) => field.value);
  const secondaryActive = values.some(Boolean);
  // Temizleme yumuşak gezinme: anahtar süzgeç değişince formu yeniden kurar, yazılmış değer kalmaz.
  const formKey = JSON.stringify([query, values]);
  return (
    <form
      key={formKey}
      method="get"
      role="search"
      aria-label={t('label')}
      className="mb-6 flex flex-col gap-3"
    >
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start">
        <div className={cn(fieldClasses.root, 'mb-0 grow')}>
          <label htmlFor={fieldId(SEARCH_PARAM)} className={fieldClasses.label}>
            {searchLabel}
          </label>
          <input
            id={fieldId(SEARCH_PARAM)}
            type="search"
            name={SEARCH_PARAM}
            defaultValue={query ?? ''}
            minLength={SEARCH_MIN_LENGTH}
            maxLength={queryMaxLength}
            autoComplete="off"
            enterKeyHint="search"
            aria-describedby={hintId}
            className={fieldClasses.control}
          />
          <FieldHint id={hintId}>{t('searchHint', { min: SEARCH_MIN_LENGTH })}</FieldHint>
        </div>
        <button type="submit" className={cn(buttonVariants(), 'sm:mt-7')}>
          {t('submit')}
        </button>
      </div>
      <details open={secondaryActive}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">
          {t('more')}
        </summary>
        <div className="mt-2 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((field) => (
            <Field key={field.name} field={field} />
          ))}
        </div>
      </details>
      {query || secondaryActive ? (
        <p>
          <Link href={path} className={buttonVariants({ variant: 'outline' })}>
            {t('clear')}
          </Link>
        </p>
      ) : null}
    </form>
  );
}

/** Boş liste: süzgeç varsa "sonuç yok + temizle", yoksa genel boş durum. */
export async function ListEmptyState({ path, filtered }: { path: string; filtered: boolean }) {
  const t = await getTranslations('public');
  if (!filtered) return <EmptyState title={t('empty')} />;
  return (
    <EmptyState
      title={t('filters.noResults')}
      description={t('filters.noResultsHint')}
      action={
        <Link href={path} className={buttonVariants({ variant: 'outline' })}>
          {t('filters.clear')}
        </Link>
      }
    />
  );
}
