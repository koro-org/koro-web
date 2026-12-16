'use client';

import { CheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type {
  ComponentProps,
  HTMLInputAutoCompleteAttribute,
  HTMLInputTypeAttribute,
  ReactNode,
} from 'react';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';

import { chipClassName } from '@/components/koro/cip';
import { FieldError, FieldHint, fieldClasses } from '@/components/ui/field';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import { fieldErrorKey, fieldId, useFormMeta } from './api-form';
import { ClientSubmitButton } from './client-form';
import { RetryAfterNote } from './retry-after-note';

/**
 * Form alanları (`ApiForm` içinde; görünüm `components/ui/field.tsx`, WEB-048). Erişilebilirlik sözleşmesi: her
 * girdinin `<label>`'ı var; ipucu ve hata `aria-describedby` ile bağlı; hatalı girdi `aria-invalid`; grup alanları `<fieldset>` + `<legend>`. Etiket metni
 * `ApiForm`'un `labels` haritasından gelir (hata özetiyle aynı metin).
 */
function useField(name: string) {
  const { id, labels } = useFormMeta();
  const { register, control } = useFormContext();
  const { errors } = useFormState({ control, name });
  const { tk } = useKeyTranslator();
  const inputId = fieldId(id, name);
  const errorKey = fieldErrorKey(errors, name);
  return {
    register,
    inputId,
    label: labels[name] ?? name,
    error: errorKey ? tk(errorKey) : undefined,
    hintId: `${inputId}-hint`,
    errorId: `${inputId}-error`,
  };
}

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined || undefined;
}

type TextFieldProps = {
  name: string;
  type?: Extract<
    HTMLInputTypeAttribute,
    'text' | 'email' | 'password' | 'date' | 'datetime-local' | 'month' | 'tel' | 'url' | 'number'
  >;
  autoComplete?: HTMLInputAutoCompleteAttribute;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'email' | 'tel' | 'url';
  step?: 'any' | number;
  hint?: ReactNode;
  required?: boolean;
  spellCheck?: boolean;
  autoCapitalize?: 'off' | 'none' | 'sentences' | 'words';
};

export function TextField({ name, type = 'text', hint, required, ...input }: TextFieldProps) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <div className={fieldClasses.root}>
      <label htmlFor={inputId} className={fieldClasses.label}>
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        required={required}
        className={fieldClasses.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...input}
        {...register(name)}
      />
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

/** Çok satırlı metin (`<textarea>`); erişilebilirlik sözleşmesi `TextField` ile aynı. */
export function TextAreaField({
  name,
  hint,
  required,
  rows = 4,
}: {
  name: string;
  hint?: ReactNode;
  required?: boolean;
  rows?: number;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <div className={fieldClasses.root}>
      <label htmlFor={inputId} className={fieldClasses.label}>
        {label}
      </label>
      <textarea
        id={inputId}
        rows={rows}
        className={cn(fieldClasses.control, fieldClasses.textarea)}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...register(name)}
      />
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

/**
 * Çip görünümlü onay kutusu (koro-design `koro-cip--girdi`; WEB-120 Profil › İlgi alanları, WEB-121 kitle
 * düzenleyicisi). Görünüm liste çipiyle aynı (`chipClassName`); kutu ekran okuyucu ve klavye için gerçek `checkbox`
 * kalır ama görünmez ve çipin tamamını kaplar: işaretçi ve dokunma doğrudan girdiye düşer (`company-compose` kalıbı,
 * e2e `check()` de bu sayede çalışır). Seçili çip mor dolgu + onay simgesi (renk tek başına durumu taşımaz).
 */
function CipKutusu({
  id,
  children,
  ...input
}: Omit<ComponentProps<'input'>, 'type' | 'className' | 'children'> & {
  id: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        chipClassName,
        'relative cursor-pointer has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-60',
      )}
    >
      <input
        id={id}
        type="checkbox"
        className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed"
        {...input}
      />
      <CheckIcon aria-hidden="true" className="hidden size-[15px] peer-checked:block" />
      {children}
    </label>
  );
}

/**
 * Tek onay kutusu: alan değeri boolean. Açıklama (ör. açılır rıza metni) `description` ile kutuya bağlanır. Zorunlu
 * kutu (sözleşmede `const: true`) yalnız işaretlenince geçer.
 */
export function CheckboxField({
  name,
  hint,
  description,
  required,
  appearance = 'kutu',
}: {
  name: string;
  hint?: ReactNode;
  description?: ReactNode;
  required?: boolean;
  /** `cip`: tek çip (`CipKutusu`); ipucu ve açıklama gösterilmez. */
  appearance?: 'kutu' | 'cip';
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  const descriptionId = `${inputId}-description`;
  if (appearance === 'cip') {
    return (
      <div className="flex flex-col items-start gap-1.5">
        {error ? <FieldError id={errorId}>{error}</FieldError> : null}
        <CipKutusu
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          {...register(name)}
        >
          {label}
        </CipKutusu>
      </div>
    );
  }
  return (
    <div className={fieldClasses.root}>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      <div className={fieldClasses.choice}>
        <input
          id={inputId}
          type="checkbox"
          required={required}
          className={fieldClasses.choiceInput}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(
            hint ? hintId : false,
            description ? descriptionId : false,
            error ? errorId : false,
          )}
          {...register(name)}
        />
        <label htmlFor={inputId} className={fieldClasses.choiceLabel}>
          {label}
        </label>
      </div>
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {description ? (
        <div id={descriptionId} className={fieldClasses.hint}>
          {description}
        </div>
      ) : null}
    </div>
  );
}

type Option = { value: string; label: ReactNode; description?: ReactNode };

/**
 * Çoklu seçim: kutuların hepsi aynı alanı (`name`) yazar, değer seçilen `value`'ların dizisidir. (Tek kutulu grupta
 * react-hook-form dizi yerine değer/`false` döndürür; şema bunu diziye çevirir: `choiceArray`.) Hata grup adına
 * yazılır. `max` verilirse sınıra ulaşınca seçilmemiş kutular kapanır (seçili olan bırakılabilir); sınırı söyleyen metin
 * `hint`'te olmalı (kapalı kutunun nedeni okunur).
 */
export function ChoiceGroup({
  name,
  options,
  hint,
  max,
  appearance = 'kutu',
  hideLegend = false,
  legendEnd,
}: {
  name: string;
  options: readonly Option[];
  hint?: ReactNode;
  max?: number;
  /**
   * `cip`: çerçevesiz grup, seçenekler yan yana çip (`CipKutusu`); hata çiplerin üstünde, ipucu altında.
   */
  appearance?: 'kutu' | 'cip';
  /** Grup adı (`legend`) yalnız ekran okuyucuya (bölüm başlığı zaten söylüyorsa; Profil › İlgi alanları). */
  hideLegend?: boolean;
  /** Başlığın yanında ikincil metin ("2 seçili"). */
  legendEnd?: ReactNode;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  const { control } = useFormContext();
  const value: unknown = useWatch({ control, name, disabled: max === undefined });
  const chosen = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  const full = max !== undefined && chosen.length >= max;
  const field = register(name);
  const legend = (
    <legend
      className={
        hideLegend
          ? 'sr-only'
          : appearance === 'cip'
            ? fieldClasses.chipLegend
            : fieldClasses.legend
      }
    >
      {label}
      {legendEnd && !hideLegend ? (
        <span className="font-normal text-muted-foreground">{legendEnd}</span>
      ) : null}
    </legend>
  );
  if (appearance === 'cip') {
    return (
      <fieldset
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0"
      >
        {legend}
        {error ? <FieldError id={errorId}>{error}</FieldError> : null}
        <div className="flex flex-wrap gap-2">
          {options.map((option, i) => {
            const id = i === 0 ? inputId : `${inputId}-${option.value}`;
            return (
              <CipKutusu
                key={option.value}
                id={id}
                value={option.value}
                aria-invalid={error ? true : undefined}
                {...field}
                disabled={field.disabled || (full && !chosen.includes(option.value))}
              >
                {option.label}
              </CipKutusu>
            );
          })}
        </div>
        {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      </fieldset>
    );
  }
  return (
    <fieldset
      aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
      className={fieldClasses.fieldset}
    >
      {legend}
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      {options.map((option, i) => {
        const id = i === 0 ? inputId : `${inputId}-${option.value}`;
        return (
          <div key={option.value} className={fieldClasses.choice}>
            <input
              id={id}
              type="checkbox"
              value={option.value}
              className={fieldClasses.choiceInput}
              aria-invalid={error ? true : undefined}
              {...field}
              disabled={field.disabled || (full && !chosen.includes(option.value))}
            />
            <label htmlFor={id} className={fieldClasses.choiceLabel}>
              {option.label}
            </label>
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * Tek seçim (radyo) grubu; `name` bir alan, her seçenek bir değer. `aria-invalid` radyoda değil grupta
 * (`radiogroup`) desteklenir (ARIA 1.2); grubun adı `<legend>`'dır.
 */
export function RadioGroup({
  name,
  options,
  hint,
  required,
  appearance = 'kutu',
}: {
  name: string;
  options: readonly Option[];
  hint?: ReactNode;
  required?: boolean;
  /** `satir`: çerçevesiz grup, seçenekler yan yana (kısa iki-üç seçenek; prototip "Tür: Tüzel kişi · Şahıs şirketi"). */
  appearance?: 'kutu' | 'satir';
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  const legendId = `${inputId}-legend`;
  const satir = appearance === 'satir';
  return (
    <fieldset
      role="radiogroup"
      aria-labelledby={legendId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
      className={
        satir
          ? 'mb-4 flex min-w-0 flex-wrap items-center gap-x-6 border-0 p-0'
          : fieldClasses.fieldset
      }
    >
      <legend
        id={legendId}
        className={satir ? cn(fieldClasses.label, 'mb-1.5 p-0') : fieldClasses.legend}
      >
        {label}
      </legend>
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      {options.map((option, i) => {
        const id = i === 0 ? inputId : `${inputId}-${option.value}`;
        return (
          <div key={option.value} className={fieldClasses.choice}>
            <input
              id={id}
              type="radio"
              value={option.value}
              className={fieldClasses.choiceInput}
              required={required}
              aria-describedby={option.description ? `${id}-description` : undefined}
              {...register(name)}
            />
            <div className="flex min-w-0 flex-col">
              <label htmlFor={id} className={fieldClasses.choiceLabel}>
                {option.label}
              </label>
              {option.description ? (
                <div id={`${id}-description`} className={fieldClasses.hint}>
                  {option.description}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * Bağımsız onay kutuları grubu: her kutu kendi boolean alanıdır (`<name>.<anahtar>`), hata grup adına
 * (`<name>`) yazılır. İsteğe bağlı rızalar için: kutular varsayılan olarak boştur. `disabled` kutu kilitlidir (değeri
 * gösterilir, değiştirilemez); nedeni grubun `hint`'inde söylenir.
 */
export function CheckboxGroup({
  name,
  items,
  hint,
}: {
  name: string;
  items: readonly { key: string; label: ReactNode; description?: ReactNode; disabled?: boolean }[];
  hint?: ReactNode;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <fieldset
      aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
      className={fieldClasses.fieldset}
    >
      <legend className={fieldClasses.legend}>{label}</legend>
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      {items.map((item, i) => {
        const id = i === 0 ? inputId : `${inputId}-${item.key}`;
        const field = register(`${name}.${item.key}`);
        return (
          <div key={item.key} className={fieldClasses.choice}>
            <input
              id={id}
              type="checkbox"
              className={fieldClasses.choiceInput}
              aria-invalid={error ? true : undefined}
              aria-describedby={item.description ? `${id}-description` : undefined}
              {...field}
              disabled={field.disabled || item.disabled}
            />
            <div className="flex min-w-0 flex-col">
              <label htmlFor={id} className={fieldClasses.choiceLabel}>
                {item.label}
              </label>
              {item.description ? (
                <div id={`${id}-description`} className={fieldClasses.hint}>
                  {item.description}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * Gönder düğmesi: hidrasyona kadar `disabled` (WEB-051, `ClientSubmitButton`); istek sürerken `aria-disabled` ve
 * "gönderiliyor" metni (odak kaybolmasın diye `disabled` değil; çift gönderimi `ApiForm` engeller); 429 `Retry-After`
 * beklemesinde (WEB-067) yine `aria-disabled` ve kalan süre düğmenin açıklamasında.
 */
export function SubmitButton({
  children,
  className,
}: {
  children: ReactNode;
  /** Görünüm (ör. geri alınamaz eylemde `buttonVariants({ variant: 'destructive' })`); varsayılan birincil. */
  className?: string;
}) {
  const { control } = useFormContext();
  const { isSubmitting } = useFormState({ control });
  const { id, wait } = useFormMeta();
  const t = useTranslations('forms');
  const waiting = wait.left > 0;
  const waitId = `${id}-retry-after`;
  // Düğme hep aynı yerde kalır (sarmalayıcı yok): bekleme başlayınca yeniden kurulup odağı kaybetmesin.
  return (
    <>
      <ClientSubmitButton
        busy={isSubmitting || waiting}
        describedBy={waiting ? waitId : undefined}
        className={className}
      >
        {isSubmitting ? t('submitting') : children}
      </ClientSubmitButton>
      <RetryAfterNote id={waitId} left={wait.left} />
    </>
  );
}

/**
 * Açılır liste. Seçenekler sözleşmedeki enum'dan (ya da Go'dan gelen listeden) kurulur; `empty` verilirse en başta
 * değeri boş metin olan seçenek çıkar ("seçilmedi" / "temizle").
 */
export function SelectField({
  name,
  options,
  empty,
  hint,
  required,
}: {
  name: string;
  options: readonly { value: string; label: ReactNode }[];
  empty?: ReactNode;
  hint?: ReactNode;
  required?: boolean;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <div className={fieldClasses.root}>
      <label htmlFor={inputId} className={fieldClasses.label}>
        {label}
      </label>
      <select
        id={inputId}
        required={required}
        className={fieldClasses.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...register(name)}
      >
        {empty !== undefined ? <option value="">{empty}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

/**
 * Dosya seçimi (değer `FileList`). `accept` tarayıcının seçim penceresini daraltır; tür/boyut ön denetimi Zod
 * şemasında (`fileSchema`), asıl denetim Go'da (içerik baytları, virüs taraması).
 */
export function FileField({
  name,
  accept,
  hint,
  required,
}: {
  name: string;
  accept: readonly string[];
  hint?: ReactNode;
  required?: boolean;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <div className={fieldClasses.root}>
      <label htmlFor={inputId} className={fieldClasses.label}>
        {label}
      </label>
      <input
        id={inputId}
        type="file"
        className={fieldClasses.file}
        accept={accept.join(',')}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...register(name)}
      />
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
