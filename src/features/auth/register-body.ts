import { z } from 'zod';

import { collectableConsents, consentProof } from '@/features/consent/notices';
import { TERMS_REQUIRED_KEY, termsAcceptedField } from '@/features/consent/terms';
import type { Locale } from '@/i18n/routing';
import { apiLocale } from '@/i18n/api-locale';
import type { NoticeDTO, RegisterInputBody } from '@/lib/api/generated/model';
import { RegisterAccountBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { blankAsUndefined, filled } from '@/lib/forms/schema';

/**
 * Kayıt formu: alan kuralları `RegisterAccountBody`'den (Orval). Görünmeyen alanlar (dil, gösterilen aydınlatma
 * metni, kabul edilen kullanım koşulu sürümü, rıza kanıtları) gönderimde eklenir. `consents`: amaç kodu → işaretli mi
 * (kutular varsayılan boş). `terms_accepted`: zorunlu kullanım koşulları kutusu (Q-17, BE-118).
 */
export const registerFormSchema = z.object({
  signup_persona: RegisterAccountBody.shape.signup_persona,
  first_name: RegisterAccountBody.shape.first_name,
  last_name: RegisterAccountBody.shape.last_name,
  email: filled(RegisterAccountBody.shape.email),
  password: RegisterAccountBody.shape.password,
  birth_date: blankAsUndefined(RegisterAccountBody.shape.birth_date),
  terms_accepted: termsAcceptedField,
  consents: z.record(z.string(), z.boolean()),
});

export type RegisterFormValues = z.output<typeof registerFormSchema>;
export type SignupPersona = RegisterFormValues['signup_persona'];

export const SIGNUP_PERSONAS = RegisterAccountBody.shape.signup_persona.options;

/** Kayıt sayfasında gösterilecek metinler (Go'nun `listCurrentNotices` yanıtından; karar Go'da). */
export function registrationNotices(notices: readonly NoticeDTO[]) {
  return {
    privacy: notices.find((n) => n.kind === 'privacy_notice'),
    terms: notices.find((n) => n.kind === 'terms_of_use'),
    // Yalnız şu an toplanabilir rızaların kutusu gösterilir (`collectable: false` → kutu yok; BE-114).
    consents: collectableConsents(notices),
  };
}

/**
 * Form değerleri + gösterilen metinler → `registerAccount` gövdesi. Aydınlatma metni gösterilmeden ve kullanım
 * koşulları kabul edilmeden kayıt olmaz (Go da reddeder: `identity.privacy_notice_invalid`, 422 /
 * `consent.terms_not_current`). Kabul edilen koşul sürümü kullanıcının gördüğü metnin sürümüdür. Rıza kanıtı,
 * kullanıcının gördüğü metnin sürümü ve özeti.
 */
export function registerBody(
  values: RegisterFormValues,
  notices: readonly NoticeDTO[],
  locale: Locale,
): RegisterInputBody {
  const { privacy, terms, consents } = registrationNotices(notices);
  if (!privacy || !terms) throw new FormMessageError('auth.register.noticesUnavailable');
  if (values.terms_accepted !== true) throw new FormMessageError(TERMS_REQUIRED_KEY);
  const granted = consents
    .filter((n) => values.consents[n.purpose_code] === true)
    .map((n) => ({ purpose_code: n.purpose_code, ...consentProof(n) }));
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
    ...(granted.length > 0 ? { consents: granted } : {}),
  };
}
