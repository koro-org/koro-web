import { z } from 'zod';

import { optionalBirthDate, withBirthDate } from '@/features/birth-date/birth-date';
import type { MeDTO, UpdateMeInputBody } from '@/lib/api/generated/model';
import { UpdateMeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { filled } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Kayıt bilgilerinin onayı (BE-269, WEB-150; saf, birim testli). `getMe.signup_details_unconfirmed` iken ad, soyad ve
 * kişi türü bir kez gösterilir; `updateMe` düzeltmeleri `confirm_signup_details` ile birlikte alır, sonra kişi türü
 * kilitlenir (409 `identity.signup_persona_locked`). Öğrencide hesapta doğum tarihi yoksa aynı formda istenir: ayrı
 * `BirthDateGate` ekranı çıkmaz. Kurallar Go'nun; burada yalnız alanın gösterilip gösterilmeyeceği seçilir.
 */
export type SignupDetails = Pick<
  MeDTO,
  'first_name' | 'last_name' | 'signup_persona' | 'birth_date'
>;

export function asksBirthDate(persona: string | undefined, stored: string | undefined): boolean {
  return persona === 'student' && !stored;
}

/** `stored`: hesaptaki doğum tarihi; yoksa öğrenciden zorunlu. */
export function signupDetailsSchema(stored: string | undefined) {
  return z
    .object({
      first_name: filled(UpdateMeBody.shape.first_name.unwrap()),
      last_name: filled(UpdateMeBody.shape.last_name.unwrap()),
      signup_persona: UpdateMeBody.shape.signup_persona.unwrap(),
      birth_date: optionalBirthDate,
    })
    .superRefine((value, ctx) => {
      if (asksBirthDate(value.signup_persona, stored) && !value.birth_date) {
        ctx.addIssue({ code: 'custom', path: ['birth_date'], message: FORM_ERROR_KEYS.required });
      }
    });
}

/** Görünmeyen doğum tarihi (öğrenci değil ya da hesapta var) gövdeye girmez. */
export function signupDetailsBody(
  { birth_date, ...details }: z.output<ReturnType<typeof signupDetailsSchema>>,
  stored: string | undefined,
): UpdateMeInputBody {
  return {
    ...withBirthDate(
      details,
      asksBirthDate(details.signup_persona, stored) ? birth_date : undefined,
    ),
    confirm_signup_details: true,
  };
}
