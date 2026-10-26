'use client';

import { useTranslations } from 'next-intl';
import type { HTMLInputAutoCompleteAttribute, HTMLInputTypeAttribute, ReactNode } from 'react';
import { useFormContext, useFormState } from 'react-hook-form';

import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { fieldErrorKey, fieldId, useFormMeta } from './api-form';

/**
 * Stilsiz form alanları (`ApiForm` içinde). Erişilebilirlik sözleşmesi: her girdinin `<label>`'ı var; ipucu ve hata
 * `aria-describedby` ile bağlı; hatalı girdi `aria-invalid`; grup alanları `<fieldset>` + `<legend>`. Etiket metni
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
    <div>
      <label htmlFor={inputId}>{label}</label>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      <input
        id={inputId}
        type={type}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...input}
        {...register(name)}
      />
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
    <div>
      <label htmlFor={inputId}>{label}</label>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      <textarea
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...register(name)}
      />
    </div>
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
}: {
  name: string;
  hint?: ReactNode;
  description?: ReactNode;
  required?: boolean;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  const descriptionId = `${inputId}-description`;
  return (
    <div>
      {error ? <p id={errorId}>{error}</p> : null}
      <input
        id={inputId}
        type="checkbox"
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(
          hint ? hintId : false,
          description ? descriptionId : false,
          error ? errorId : false,
        )}
        {...register(name)}
      />
      <label htmlFor={inputId}>{label}</label>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {description ? <div id={descriptionId}>{description}</div> : null}
    </div>
  );
}

type Option = { value: string; label: ReactNode; description?: ReactNode };

/**
 * Çoklu seçim: kutuların hepsi aynı alanı (`name`) yazar, değer seçilen `value`'ların dizisidir. (Tek kutulu grupta
 * react-hook-form dizi yerine değer/`false` döndürür; şema bunu diziye çevirir.) Hata grup adına yazılır.
 */
export function ChoiceGroup({
  name,
  options,
  hint,
}: {
  name: string;
  options: readonly Option[];
  hint?: ReactNode;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <fieldset aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}>
      <legend>{label}</legend>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      {options.map((option, i) => {
        const id = i === 0 ? inputId : `${inputId}-${option.value}`;
        return (
          <div key={option.value}>
            <input
              id={id}
              type="checkbox"
              value={option.value}
              aria-invalid={error ? true : undefined}
              {...register(name)}
            />
            <label htmlFor={id}>{option.label}</label>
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
}: {
  name: string;
  options: readonly Option[];
  hint?: ReactNode;
  required?: boolean;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  const legendId = `${inputId}-legend`;
  return (
    <fieldset
      role="radiogroup"
      aria-labelledby={legendId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
    >
      <legend id={legendId}>{label}</legend>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      {options.map((option, i) => {
        const id = i === 0 ? inputId : `${inputId}-${option.value}`;
        return (
          <div key={option.value}>
            <input
              id={id}
              type="radio"
              value={option.value}
              required={required}
              aria-describedby={option.description ? `${id}-description` : undefined}
              {...register(name)}
            />
            <label htmlFor={id}>{option.label}</label>
            {option.description ? <div id={`${id}-description`}>{option.description}</div> : null}
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * Bağımsız onay kutuları grubu: her kutu kendi boolean alanıdır (`<name>.<anahtar>`), hata grup adına
 * (`<name>`) yazılır. İsteğe bağlı rızalar için: kutular varsayılan olarak boştur.
 */
export function CheckboxGroup({
  name,
  items,
  hint,
}: {
  name: string;
  items: readonly { key: string; label: ReactNode; description?: ReactNode }[];
  hint?: ReactNode;
}) {
  const { register, inputId, label, error, hintId, errorId } = useField(name);
  return (
    <fieldset aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}>
      <legend>{label}</legend>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      {items.map((item, i) => {
        const id = i === 0 ? inputId : `${inputId}-${item.key}`;
        return (
          <div key={item.key}>
            <input
              id={id}
              type="checkbox"
              aria-invalid={error ? true : undefined}
              aria-describedby={item.description ? `${id}-description` : undefined}
              {...register(`${name}.${item.key}`)}
            />
            <label htmlFor={id}>{item.label}</label>
            {item.description ? <div id={`${id}-description`}>{item.description}</div> : null}
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * Gönder düğmesi: istek sürerken `aria-disabled` ve "gönderiliyor" metni (odak kaybolmasın diye `disabled`
 * değil; çift gönderimi `ApiForm` engeller).
 */
export function SubmitButton({ children }: { children: ReactNode }) {
  const { control } = useFormContext();
  const { isSubmitting } = useFormState({ control });
  const t = useTranslations('forms');
  return (
    <button type="submit" aria-disabled={isSubmitting || undefined}>
      {isSubmitting ? t('submitting') : children}
    </button>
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
    <div>
      <label htmlFor={inputId}>{label}</label>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      <select
        id={inputId}
        required={required}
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
    <div>
      <label htmlFor={inputId}>{label}</label>
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? <p id={errorId}>{error}</p> : null}
      <input
        id={inputId}
        type="file"
        accept={accept.join(',')}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
        {...register(name)}
      />
    </div>
  );
}
