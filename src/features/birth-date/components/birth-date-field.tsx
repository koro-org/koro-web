'use client';

import { useTranslations } from 'next-intl';

import { TextField } from '@/components/forms/fields';

/**
 * Doğum tarihi girdisi (`birth_date`, `<input type="date">` → `YYYY-MM-DD`): istem, öğrenci doğrulama formları ve
 * hesap bilgileri ortak. Etiketi formun `labels`'ı verir (`birthDate.field`); ipucu tarihin neden istendiğini ve bir
 * kez girildiğini söyler. Go'nun 422 `identity.birth_date_required` / `identity.invalid_birth_date` yanıtı
 * (`body.birth_date`) bu alana yazılır.
 */
export function BirthDateField({ required }: { required?: boolean }) {
  const t = useTranslations('birthDate');
  return (
    <TextField
      name="birth_date"
      type="date"
      autoComplete="bday"
      hint={t('hint')}
      required={required}
    />
  );
}
