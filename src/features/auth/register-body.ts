import { z } from 'zod';

import type { Locale } from '@/i18n/routing';
import { apiLocale } from '@/i18n/api-locale';
import type { NoticeDTO, RegisterInputBody } from '@/lib/api/generated/model';
import { RegisterAccountBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { blankAsUndefined, filled } from '@/lib/forms/schema';

/**
 * Kayıt formu: alan kuralları `RegisterAccountBody`'den (Orval). Görünmeyen alanlar (dil, gösterilen aydınlatma
 * metni, rıza kanıtları) gönderimde eklenir. `consents`: amaç kodu → işaretli mi (kutular varsayılan boş).
 */
export const registerFormSchema = z.object({
  signup_persona: RegisterAccountBody.shape.signup_persona,
  first_name: RegisterAccountBody.shape.first_name,
  last_name: RegisterAccountBody.shape.last_name,
  email: filled(RegisterAccountBody.shape.email),
  password: RegisterAccountBody.shape.password,
  birth_date: blankAsUndefined(RegisterAccountBody.shape.birth_date),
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
    consents: notices.filter(
      (n): n is NoticeDTO & { purpose_code: string } =>
        n.kind === 'consent_text' && n.collectable === true && !!n.purpose_code,
    ),
  };
}

/**
 * Form değerleri + gösterilen metinler → `registerAccount` gövdesi. Aydınlatma metni gösterilmeden kayıt olmaz
 * (Go da reddeder: `identity.privacy_notice_invalid`). Rıza kanıtı, kullanıcının gördüğü metnin sürümü ve özeti.
 */
export function registerBody(
  values: RegisterFormValues,
  notices: readonly NoticeDTO[],
  locale: Locale,
): RegisterInputBody {
  const { privacy, consents } = registrationNotices(notices);
  if (!privacy) throw new FormMessageError('auth.register.noticesUnavailable');
  const granted = consents
    .filter((n) => values.consents[n.purpose_code] === true)
    .map((n) => ({
      purpose_code: n.purpose_code,
      notice_version_id: n.notice_version_id,
      text_sha256: n.body_sha256,
    }));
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
    ...(granted.length > 0 ? { consents: granted } : {}),
  };
}
