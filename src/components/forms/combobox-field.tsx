'use client';

import type { ReactNode } from 'react';
import { useController, useFormContext } from 'react-hook-form';

import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { FieldError, FieldHint, fieldClasses } from '@/components/ui/field';

import { describedBy, useField } from './fields';

/**
 * Aramalı açılır liste alanı (`Combobox`; WEB-129): uzun katalogda `SelectField` yerine. Erişilebilirlik sözleşmesi
 * aynı (etiket, ipucu ve hata düğmeye bağlı; hata özeti düğmeye odaklanır). Değer seçilmediyse boş metindir.
 */
export function ComboboxField({
  name,
  options,
  placeholder,
  hint,
  required,
}: {
  name: string;
  options: readonly ComboboxOption[];
  placeholder: string;
  hint?: ReactNode;
  required?: boolean;
}) {
  const { inputId, label, error, hintId, errorId } = useField(name);
  const { control } = useFormContext();
  const {
    field: { ref, value, onChange, onBlur },
  } = useController({ control, name });
  return (
    <div className={fieldClasses.root}>
      <label htmlFor={inputId} className={fieldClasses.label}>
        {label}
      </label>
      <Combobox
        ref={ref}
        id={inputId}
        name={name}
        options={options}
        value={typeof value === 'string' ? value : ''}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        label={label}
        className={fieldClasses.control}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint ? hintId : false, error ? errorId : false)}
      />
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
