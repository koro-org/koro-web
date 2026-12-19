'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { PERSONA_CHOICES } from '@/features/auth/register-body';
import { BirthDateField } from '@/features/birth-date/components/birth-date-field';
import { RightsLinks } from '@/features/birth-date/components/rights-links';
import { useRouter } from '@/i18n/navigation';
import { updateMe } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  asksBirthDate,
  signupDetailsBody,
  signupDetailsSchema,
  type SignupDetails,
} from '../signup-details';

/** Bilgiler başka yerden (öteki sekme, mobil) onaylanmış: ileti gösterilir, sayfa yenilenir. */
const ALREADY_SET = new Set(['identity.signup_persona_locked', 'identity.birth_date_locked']);

/**
 * Kayıt bilgilerinin bir kezlik onayı (`SignupDetailsGate`): kayıt formunun alanları dolu gelir, yanlışsa düzeltilir,
 * tek `updateMe` hepsini yazar ve onaylar. Başarıda sayfa verisi yenilenir (kişi türü değiştiyse Go yeni kitlenin
 * koşullarını isteyebilir: `TermsGate`).
 */
export function SignupDetailsPrompt({ details }: { details: SignupDetails }) {
  const t = useTranslations('signupDetails.prompt');
  const ta = useTranslations('auth');
  const tb = useTranslations('birthDate');
  const router = useRouter();
  const guard = useStepUpGuard();
  const stored = details.birth_date;
  const [schema] = useState(() => signupDetailsSchema(stored));
  const form = useApiForm(schema, {
    first_name: details.first_name,
    last_name: details.last_name,
    signup_persona: PERSONA_CHOICES.find((value) => value === details.signup_persona),
    birth_date: '',
  });
  const persona = useWatch({ control: form.control, name: 'signup_persona' });
  const birthDate = asksBirthDate(persona, stored);
  return (
    <main id="main">
      <h1 tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h1>
      <p>{t('intro')}</p>
      {/* Grup çerçevesi ve hata özeti de girdilerin en büyük genişliğinde (`fieldClasses.control`). */}
      <div className="max-w-xl">
        <ApiForm
          id="signup-details"
          form={form}
          labels={{
            first_name: ta('fields.firstName'),
            last_name: ta('fields.lastName'),
            signup_persona: ta('register.personaTitle'),
            ...(birthDate ? { birth_date: tb('field') } : {}),
          }}
          submit={async (values) => {
            try {
              return okData(await guard(() => updateMe(signupDetailsBody(values, stored))));
            } catch (error) {
              if (error instanceof ApiError && error.code && ALREADY_SET.has(error.code)) {
                router.refresh();
              }
              throw error;
            }
          }}
          onSuccess={() => router.refresh()}
        >
          <TextField name="first_name" autoComplete="given-name" required />
          <TextField name="last_name" autoComplete="family-name" required />
          <RadioGroup
            name="signup_persona"
            required
            options={PERSONA_CHOICES.map((value) => ({ value, label: ta(`personas.${value}`) }))}
          />
          {birthDate ? <BirthDateField required /> : null}
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </div>
      <RightsLinks intro={t('exemptIntro')} />
    </main>
  );
}
