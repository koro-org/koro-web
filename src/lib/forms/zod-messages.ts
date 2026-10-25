import type { z } from 'zod';

/**
 * Zod sorunu → çeviri anahtarı (`forms.errors.*`). Form hatalarının `message` alanı her zaman bir çeviri anahtarıdır;
 * metne alan bileşeni çevirir. Zod'un İngilizce iletileri kullanıcıya hiç gösterilmez.
 * Kurallar sözleşmeden (Orval'ın ürettiği şema) gelir; burada yalnız iletinin hangi anahtara düştüğü seçilir.
 */
export const FORM_ERROR_KEYS = {
  required: 'forms.errors.required',
  tooShort: 'forms.errors.tooShort',
  tooLong: 'forms.errors.tooLong',
  format: 'forms.errors.format',
  choose: 'forms.errors.choose',
  invalid: 'forms.errors.invalid',
} as const;

export type FormErrorKey = (typeof FORM_ERROR_KEYS)[keyof typeof FORM_ERROR_KEYS];

export function zodIssueKey(issue: z.core.$ZodRawIssue): FormErrorKey {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined || issue.input === null || issue.input === ''
        ? FORM_ERROR_KEYS.required
        : FORM_ERROR_KEYS.invalid;
    case 'too_small':
      return issue.input === '' || (Array.isArray(issue.input) && issue.input.length === 0)
        ? FORM_ERROR_KEYS.required
        : FORM_ERROR_KEYS.tooShort;
    case 'too_big':
      return FORM_ERROR_KEYS.tooLong;
    case 'invalid_format':
      return issue.input === '' ? FORM_ERROR_KEYS.required : FORM_ERROR_KEYS.format;
    case 'invalid_value':
      return FORM_ERROR_KEYS.choose;
    default:
      return FORM_ERROR_KEYS.invalid;
  }
}
