import { z } from 'zod';

import { TERMS_REQUIRED_KEY, termsAcceptedField } from '@/features/consent/terms';
import type { Locale } from '@/i18n/routing';
import { apiLocale } from '@/i18n/api-locale';
import type { NoticeDTO, RegisterInputBody } from '@/lib/api/generated/model';
import { RegisterAccountBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { blankAsUndefined } from '@/lib/forms/schema';

import { accountEmail, accountPassword } from './account-fields';

export const registerAccountSchema = z.object({
  // ApiForm noValidate kullandığından sonraki adıma geçmeden HTML e-posta biçimini burada denetle.
  email: accountEmail(RegisterAccountBody.shape.email).pipe(
    z
      .string()
      .includes('@', 'auth.fields.emailMissingAt')
      .regex(z.regexes.html5Email, 'auth.fields.emailFormat'),
  ),
  password: accountPassword(RegisterAccountBody.shape.password),
});

/**
 * Kayıt formu: alan kuralları `RegisterAccountBody`'den (Orval). Görünmeyen alanlar (dil, gösterilen aydınlatma
 * metni, kabul edilen kullanım koşulu sürümü) gönderimde eklenir. `terms_accepted`: zorunlu kullanım koşulları kutusu
 * (Q-17, BE-118). İsteğe bağlı rızalar kayıtta sorulmaz (koro-design B13, Q-101): Ayarlar › Gizlilik'ten verilir.
 */
export const registerFormSchema = z.object({
  signup_persona: RegisterAccountBody.shape.signup_persona,
  first_name: RegisterAccountBody.shape.first_name,
  last_name: RegisterAccountBody.shape.last_name,
  ...registerAccountSchema.shape,
  birth_date: blankAsUndefined(RegisterAccountBody.shape.birth_date),
  terms_accepted: termsAcceptedField,
});

export type RegisterFormValues = z.output<typeof registerFormSchema>;
export type SignupPersona = RegisterFormValues['signup_persona'];

export const SIGNUP_PERSONAS = RegisterAccountBody.shape.signup_persona.options;

/** Kişi türü seçeneklerinin ekran sırası (koro-design B13): kayıt ve kayıt bilgilerinin onayı. */
const PERSONA_ORDER: readonly SignupPersona[] = ['student', 'club', 'company', 'university'];
export const PERSONA_CHOICES = PERSONA_ORDER.filter((p) => SIGNUP_PERSONAS.includes(p));

/** Kayıt sayfasında gösterilecek metinler (Go'nun `listCurrentNotices` yanıtından; karar Go'da). */
export function registrationNotices(notices: readonly NoticeDTO[]) {
  return {
    privacy: notices.find((n) => n.kind === 'privacy_notice'),
    terms: notices.find((n) => n.kind === 'terms_of_use'),
  };
}

/**
 * Form değerleri + gösterilen metinler → `registerAccount` gövdesi. Aydınlatma metni gösterilmeden ve kullanım
 * koşulları kabul edilmeden kayıt olmaz (Go da reddeder: `identity.privacy_notice_invalid`, 422 /
 * `consent.terms_not_current`). Kabul edilen koşul sürümü kullanıcının gördüğü metnin sürümüdür.
 */
export function registerBody(
  values: RegisterFormValues,
  notices: readonly NoticeDTO[],
  locale: Locale,
): RegisterInputBody {
  const { privacy, terms } = registrationNotices(notices);
  if (!privacy || !terms) throw new FormMessageError('auth.register.noticesUnavailable');
  if (values.terms_accepted !== true) throw new FormMessageError(TERMS_REQUIRED_KEY);
  const isStudent = values.signup_persona === 'student';
  return {
    signup_persona: values.signup_persona,
    first_name: values.first_name,
    last_name: values.last_name,
    email: values.email,
    password: values.password,
    ...(isStudent && values.birth_date ? { birth_date: values.birth_date } : {}),
    locale: apiLocale(locale),
    privacy_notice_version_id: privacy.notice_version_id,
    terms_notice_version_id: terms.notice_version_id,
  };
}
