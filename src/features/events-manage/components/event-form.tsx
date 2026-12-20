'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  FileField,
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { PublicImage } from '@/features/public/components/public-image';
import { useRouter } from '@/i18n/navigation';
import { createEvent, updateEvent } from '@/lib/api/generated/endpoints/events/events';
import type { EventDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import {
  createEventBody,
  DEFAULT_EVENT_TIMEZONE,
  EVENT_CATEGORIES,
  EVENT_FORMATS,
  EVENT_VISIBILITIES,
  eventDefaults,
  eventFormSchema,
  eventPatchBody,
  type EventFormInput,
  hasRegistrationSettings,
  newEventDefaults,
  REGISTRATION_MODES,
} from '../event-form-model';
import { QuickImportSheet } from './quick-import-sheet';

/**
 * Etkinlik oluşturma ve düzenleme (WEB-010). Oluşturma taslak açar (`createEvent`; kayıt formu boş taslakla başlar) ve
 * etkinliğin yönetim sayfasına geçer. Düzenleme `updateEvent` + `If-Match` (= `getEvent`'in ETag'i; bayatsa 412 →
 * "güncel hâlini yükle"); yalnız değişenler gider, boşaltılan alan `clear`'a. Yayımlanmış etkinliğin zaman/yer
 * değişikliği katılımcılara bildirilir (Go). Kapak `event_cover` yüklemesi (`orgId` zorunlu); taramadan sonra görünür.
 */
function useEventLabels() {
  const t = useTranslations('eventsManage.form');
  return {
    title: t('title'),
    slug: t('slug'),
    summary: t('summary'),
    description: t('description'),
    category: t('category'),
    format: t('format'),
    starts_at: t('startsAt'),
    ends_at: t('endsAt'),
    location_name: t('locationName'),
    address: t('address'),
    city: t('city'),
    online_url: t('onlineUrl'),
    capacity: t('capacity'),
    waitlist_enabled: t('waitlist'),
    requires_registration: t('requiresRegistration'),
    registration_mode: t('registrationMode'),
    registration_opens_at: t('registrationOpensAt'),
    registration_closes_at: t('registrationClosesAt'),
    cancel_deadline_at: t('cancelDeadlineAt'),
    visibility: t('visibility'),
    checkin_enabled: t('checkin'),
    is_sensitive_category: t('sensitiveCategory'),
    cover: t('cover'),
    remove_cover: t('removeCover'),
    confirm_link_reset: t('confirmLinkReset'),
    confirm_registration_reset: t('confirmRegistrationReset'),
  };
}

export function CreateEventForm({
  orgId,
  kind,
  universityId,
  quickImport,
}: {
  orgId: string;
  kind: PanelKind;
  quickImport?: { approved: boolean; warning: string };
  universityId?: string;
}) {
  const t = useTranslations('eventsManage.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const schema = useMemo(() => eventFormSchema(DEFAULT_EVENT_TIMEZONE), []);
  const form = useApiForm(schema, newEventDefaults());
  const labels = useEventLabels();
  return (
    <>
      {kind === 'club' &&
      quickImport?.approved &&
      typeof quickImport.warning === 'string' &&
      quickImport.warning.trim() ? (
        <QuickImportSheet orgId={orgId} eventForm={form} warning={quickImport.warning} />
      ) : null}
      <ApiForm
        id="event-create"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            const body = createEventBody(values, universityId);
            const create = async (coverFileId?: string) => {
              const final = coverFileId ? { ...body, cover_file_id: coverFileId } : body;
              return okData(
                await createEvent(orgId, final, { headers: idempotency.headers(final) }),
              );
            };
            return values.cover
              ? uploadAndAttach(values.cover, 'event_cover', create, {
                  orgId,
                  keeper: uploads.begin(body, [values.cover]),
                })
              : create();
          })
        }
        onSuccess={(event) => router.push(orgPanelPaths(kind, orgId).event(event.event_id).home)}
      >
        <EventFields timeZone={DEFAULT_EVENT_TIMEZONE} />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </>
  );
}

export function EditEventForm({
  orgId,
  event,
  etag,
  universityId,
  coverUrl,
}: {
  orgId: string;
  event: EventDTO;
  etag?: string;
  universityId?: string;
  coverUrl?: string;
}) {
  const t = useTranslations('eventsManage.form');
  const version = useEtagVersion(etag);
  if (event.status === 'cancelled' || event.status === 'completed') {
    return <p>{t('readOnly')}</p>;
  }
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <EditForm
        orgId={orgId}
        event={event}
        version={version}
        universityId={universityId}
        coverUrl={coverUrl}
      />
    </Fragment>
  );
}

function EditForm({
  orgId,
  event,
  version,
  universityId,
  coverUrl,
}: {
  orgId: string;
  event: EventDTO;
  version: EtagVersion;
  universityId?: string;
  coverUrl?: string;
}) {
  const t = useTranslations('eventsManage.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const timeZone = event.display_timezone;
  const schema = useMemo(() => eventFormSchema(timeZone, event), [timeZone, event]);
  const initial = useMemo(() => eventDefaults(event), [event]);
  const form = useApiForm(schema, initial.values);
  const labels = useEventLabels();
  const { isDirty, dirtyFields } = form.formState;
  return (
    <>
      <SavedStatus saved={saved && !isDirty} />
      {isDirty && event.status === 'draft' ? <p role="status">{t('unsavedDraft')}</p> : null}
      {event.status === 'published' ? <p>{t('publishedNote')}</p> : null}
      <ApiForm
        id="event-edit"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = eventPatchBody(values, dirtyFields, universityId);
            const patch = async (coverFileId?: string) =>
              okData(
                await version.send((headers) =>
                  updateEvent(
                    event.event_id,
                    coverFileId ? { ...body, cover_file_id: coverFileId } : body,
                    { headers },
                  ),
                ),
              );
            return values.cover
              ? uploadAndAttach(values.cover, 'event_cover', patch, { orgId })
              : patch();
          })
        }
        onSuccess={(updated) => {
          form.reset(eventDefaults(updated).values);
          setSaved(true);
          router.refresh();
        }}
      >
        <EventFields
          timeZone={timeZone}
          event={event}
          richDescription={!initial.plainDescription}
          coverUrl={coverUrl}
          hasCover={Boolean(event.cover_file_id)}
        />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </>
  );
}

function EventFields({
  event,
  timeZone,
  richDescription = false,
  coverUrl,
  hasCover = false,
}: {
  event?: EventDTO;
  timeZone: string;
  richDescription?: boolean;
  coverUrl?: string;
  hasCover?: boolean;
}) {
  const t = useTranslations('eventsManage.form');
  const tEvents = useTranslations('events');
  const [format, requiresRegistration] = useWatch<
    EventFormInput,
    ['format', 'requires_registration']
  >({ name: ['format', 'requires_registration'] });
  return (
    <>
      <fieldset>
        <legend>{t('basics')}</legend>
        <TextField name="title" required />
        <p className="text-sm text-muted-foreground">{t('timeHint', { timeZone })}</p>
        <TextField name="starts_at" type="datetime-local" required />
        <TextField name="ends_at" type="datetime-local" required />
        <TextField name="slug" spellCheck={false} autoCapitalize="off" hint={t('slugHint')} />
        <TextAreaField name="summary" rows={2} />
        <TextAreaField
          name="description"
          rows={8}
          hint={richDescription ? t('descriptionRichHint') : t('descriptionHint')}
        />
        <SelectField
          name="category"
          options={EVENT_CATEGORIES.map((value) => ({
            value,
            label: tEvents(`categories.${value}`),
          }))}
          required
        />
        <CheckboxField name="is_sensitive_category" hint={t('sensitiveCategoryHint')} />
      </fieldset>
      <fieldset>
        <legend>{t('timeAndPlace')}</legend>
        <RadioGroup
          appearance="satir"
          name="format"
          options={EVENT_FORMATS.map((value) => ({ value, label: tEvents(`formats.${value}`) }))}
          required
        />
        <TextField name="location_name" />
        <TextField name="address" autoComplete="street-address" />
        <TextField name="city" autoComplete="address-level2" />
        {format !== 'in_person' ? (
          <TextField
            name="online_url"
            type="url"
            inputMode="url"
            spellCheck={false}
            hint={t('onlineUrlHint')}
          />
        ) : event?.online_url ? (
          <CheckboxField name="confirm_link_reset" required />
        ) : null}
      </fieldset>
      <fieldset>
        <legend>{t('registrationGroup')}</legend>
        <CheckboxField name="requires_registration" />
        {requiresRegistration ? (
          <>
            <RadioGroup
              name="registration_mode"
              options={REGISTRATION_MODES.map((value) => ({
                value,
                label: t(`registrationModes.${value}`),
                description: t(`registrationModeDescriptions.${value}`),
              }))}
              required
            />
            <TextField name="capacity" type="number" inputMode="numeric" hint={t('capacityHint')} />
            <CheckboxField name="waitlist_enabled" />
            <TextField name="registration_opens_at" type="datetime-local" />
            <TextField name="registration_closes_at" type="datetime-local" />
            <TextField name="cancel_deadline_at" type="datetime-local" />
            <CheckboxField name="checkin_enabled" hint={t('checkinHint')} />
          </>
        ) : hasRegistrationSettings(event) ? (
          <CheckboxField name="confirm_registration_reset" required />
        ) : null}
      </fieldset>
      <fieldset>
        <legend>{t('visibilityGroup')}</legend>
        <RadioGroup
          name="visibility"
          options={EVENT_VISIBILITIES.map((value) => ({
            value,
            label: t(`visibilities.${value}`),
            description: t(`visibilityDescriptions.${value}`),
          }))}
          required
        />
      </fieldset>
      <fieldset>
        <legend>{t('coverGroup')}</legend>
        {coverUrl ? <PublicImage src={coverUrl} alt={t('coverAlt')} /> : null}
        <FileField
          name="cover"
          accept={UPLOAD_RULES.event_cover.mime_types}
          hint={t('coverHint', { mb: maxMegabytes('event_cover') })}
        />
        {hasCover ? <CheckboxField name="remove_cover" /> : null}
      </fieldset>
    </>
  );
}
