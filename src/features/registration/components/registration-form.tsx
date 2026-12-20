'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useMemo } from 'react';

import { QueryStatus } from '@/components/actions/query-status';
import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  ChoiceGroup,
  RadioGroup,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { Notice } from '@/components/ui/notice';
import { NoticeText } from '@/features/consent/notice-text';
import {
  createRegistration,
  getGetEventFormQueryKey,
  useGetEventForm,
} from '@/lib/api/generated/endpoints/events/events';
import type { RegistrationSelfDTO } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import {
  buildRegistrationForm,
  type RenderedField,
  type RegistrationFormModel,
  registrationBody,
} from '../form-model';

/**
 * Etkinlik kayıt formu (WEB-005): şema Go'dan (`getEventForm`, tarayıcıdan, sayfa diliyle), alanlar ve kurallar
 * `buildRegistrationForm` ile. Gönderim `createRegistration` + zorunlu `Idempotency-Key` (aynı gövdenin yeniden
 * denemesi aynı anahtar: çift kayıt yok). Go hataları WEB-002 kalıbıyla alanlara (`body.answers.<key>`) dağılır.
 */
export function RegistrationForm({
  eventId,
  onRegistered,
  footer,
  cancel,
}: {
  eventId: string;
  onRegistered: (registration: RegistrationSelfDTO) => void;
  /** Alanların altında, düğmelerin üstünde not (onaylı etkinlik, bekleme listesi). */
  footer?: ReactNode;
  /** "Vazgeç" (pencereyi kapatır); gönder düğmesinin solunda. */
  cancel?: ReactNode;
}) {
  const t = useTranslations('registration');
  const locale = useLocale();
  const query = useGetEventForm(eventId, {
    query: {
      queryKey: [...getGetEventFormQueryKey(eventId), locale],
      select: okData,
      staleTime: 0,
    },
  });
  const model = useMemo(
    () => (query.data ? buildRegistrationForm(query.data, locale) : undefined),
    [query.data, locale],
  );
  if (!model) return <QueryStatus query={query} loading={t('loadingForm')} />;
  if (model.blocked) {
    return (
      <Notice role="alert" variant="destructive">
        {t('blocked')}
      </Notice>
    );
  }
  return (
    <DynamicForm
      key={model.formVersionId}
      eventId={eventId}
      model={model}
      onRegistered={onRegistered}
      footer={footer}
      cancel={cancel}
    />
  );
}

function DynamicForm({
  eventId,
  model,
  onRegistered,
  footer,
  cancel,
}: {
  eventId: string;
  model: RegistrationFormModel;
  onRegistered: (registration: RegistrationSelfDTO) => void;
  footer?: ReactNode;
  cancel?: ReactNode;
}) {
  const t = useTranslations('registration');
  const form = useApiForm(model.schema, model.defaults);
  const idempotency = useIdempotencyKeeper();
  const labels = Object.fromEntries(
    model.fields.map((field) => [
      field.name,
      t(field.required ? 'requiredQuestion' : 'optionalQuestion', { question: field.label }),
    ]),
  );
  return (
    <ApiForm
      id={`registration-${eventId}`}
      errorFocus={model.fields.length <= 3 ? 'firstField' : 'summary'}
      form={form}
      labels={labels}
      submit={async (values) => {
        const body = registrationBody(model, values);
        try {
          return okData(
            await createRegistration(eventId, body, { headers: idempotency.headers(body) }),
          );
        } catch (error) {
          // Son yer form açıkken doldu ve bekleme listesi yok (liste açıksa Go 201 `waitlisted` döner; BE-242).
          if (error instanceof ApiError && error.code === 'events.capacity_full') {
            throw new FormMessageError('registration.lastSpotTaken');
          }
          throw error;
        }
      }}
      onSuccess={(registration) => onRegistered(registration)}
    >
      {model.description ? <p>{model.description}</p> : null}
      {model.fields.length === 0 ? <p>{t('noQuestions')}</p> : null}
      {model.fields.map((field) => (
        <Field key={field.key} field={field} />
      ))}
      {footer}
      <div className="mt-2 flex flex-wrap gap-3 *:flex-[1_1_auto]">
        {cancel}
        <SubmitButton>{t('submit')}</SubmitButton>
      </div>
    </ApiForm>
  );
}

/** Alan türü → stilsiz form bileşeni. İpucu: Go'nun yardım metni + KVKK amacı ("Neden soruyoruz"). */
function Field({ field }: { field: RenderedField }) {
  const t = useTranslations('registration');
  const hintParts = [field.help, field.purpose ? t('purpose', { purpose: field.purpose }) : null];
  const hint = hintParts.some(Boolean) ? hintParts.filter(Boolean).join(' ') : undefined;
  const common = { name: field.name, hint, required: field.required };
  switch (field.type) {
    case 'short_text':
      return <TextField {...common} />;
    case 'long_text':
      return <TextAreaField {...common} />;
    case 'url':
      return <TextField {...common} type="url" inputMode="url" spellCheck={false} />;
    case 'phone':
      return <TextField {...common} type="tel" inputMode="tel" autoComplete="tel" />;
    case 'date':
      return <TextField {...common} type="date" />;
    case 'number':
      return <TextField {...common} type="number" inputMode="decimal" step="any" />;
    case 'single_select':
      return <RadioGroup {...common} options={field.options} />;
    case 'multi_select':
      return <ChoiceGroup name={field.name} hint={hint} options={field.options} />;
    case 'checkbox':
      return <CheckboxField {...common} />;
    case 'consent':
      return (
        <CheckboxField
          {...common}
          description={
            field.notice ? <NoticeText notice={field.notice} summary={t('readConsent')} /> : null
          }
        />
      );
    default: {
      // Sözleşmeye yeni tür gelince (`FORM_FIELD_TYPES`) burası karar ister.
      const unknown: never = field.type;
      return unknown;
    }
  }
}
