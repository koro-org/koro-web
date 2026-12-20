import { z } from 'zod';

import { optionalFileSchema } from '@/features/files/upload';
import type { EventDTO, EventPatchBody, EventWriteBody } from '@/lib/api/generated/model';
import { CreateEventBody, UpdateEventBody } from '@/lib/api/generated/zod/events/events.zod';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import { fromZonedInput, toZonedInput } from './datetime';
import { descriptionToText, textToDescription } from './description';

/**
 * Etkinlik oluşturma/düzenleme formu ↔ gövde (`createEvent`, `updateEvent`; WEB-010). Saf; birim testli.
 *
 * - Kurallar sözleşmeden (`CreateEventBody`, `UpdateEventBody`); zaman tutarlılığı, yayın koşulları (çevrim içi
 *   bağlantı, form), geçmiş tarih Go'da.
 * - Zamanlar etkinliğin gösterim saat diliminde girilir (`datetime.ts`).
 * - Düzenleme PATCH'i yalnız değişen alanları taşır; boşaltılan isteğe bağlı alan `clear` listesine girer (sözleşme:
 *   `clear` = "Optional fields to empty"). Açıklama düz metindir (`description.ts`): zengin açıklama değiştirilmedikçe
 *   gönderilmez.
 * - "Üniversite" görünürlüğü düzenleyenin üniversitesidir (kulüpte `getClub.university`); kimliği sayfa verir.
 */
const C = CreateEventBody.shape;
const P = UpdateEventBody.shape;

export const EVENT_CATEGORIES = C.category.options;
export const EVENT_FORMATS = C.format.options;
export const EVENT_VISIBILITIES = C.visibility.unwrap().options;
export const REGISTRATION_MODES = C.registration_mode.unwrap().options;
const CLEARABLE = P.clear.unwrap().element.options;
type Clearable = (typeof CLEARABLE)[number];

/** Go `display_timezone` (v1'de tek değer); yeni etkinlik için de bu. */
export const DEFAULT_EVENT_TIMEZONE = 'Europe/Istanbul';

const text = (schema: z.ZodString) => blankAsUndefined(schema.optional());

/** Saat dilimsiz girdi → ISO; zorunluysa boş geçmez. Teklif formu da kullanır (WEB-012). */
export function zonedTime(timeZone: string, required: boolean) {
  const parsed = z.string().transform((value, ctx) => {
    const iso = fromZonedInput(value, timeZone);
    if (!iso) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.format });
      return z.NEVER;
    }
    return iso;
  });
  return required ? z.string().min(1).pipe(parsed) : blankAsUndefined(parsed.optional());
}

const REGISTRATION_FIELDS = [
  'capacity',
  'waitlist_enabled',
  'registration_mode',
  'registration_opens_at',
  'registration_closes_at',
  'cancel_deadline_at',
  'checkin_enabled',
] as const;

export function hasRegistrationSettings(event?: EventDTO) {
  return Boolean(
    event?.requires_registration &&
    (event.capacity ||
      event.waitlist_enabled ||
      event.checkin_enabled ||
      event.registration_opens_at ||
      event.registration_closes_at ||
      event.cancel_deadline_at),
  );
}

export function eventFormSchema(timeZone: string, event?: EventDTO) {
  const fields = z.object({
    title: filled(C.title),
    slug: text(C.slug.unwrap()),
    summary: text(C.summary.unwrap()),
    description: z.string(),
    category: C.category,
    format: C.format,
    starts_at: zonedTime(timeZone, true),
    ends_at: zonedTime(timeZone, true),
    location_name: text(C.location_name.unwrap()),
    address: text(C.address.unwrap()),
    city: text(C.city.unwrap()),
    online_url: text(C.online_url.unwrap()),
    capacity: blankAsUndefined(z.coerce.number().pipe(P.capacity.unwrap()).optional()),
    waitlist_enabled: z.boolean(),
    requires_registration: z.boolean(),
    registration_mode: C.registration_mode.unwrap(),
    registration_opens_at: zonedTime(timeZone, false),
    registration_closes_at: zonedTime(timeZone, false),
    cancel_deadline_at: zonedTime(timeZone, false),
    visibility: C.visibility.unwrap(),
    checkin_enabled: z.boolean(),
    is_sensitive_category: z.boolean(),
    cover: optionalFileSchema('event_cover'),
    remove_cover: z.boolean(),
    confirm_registration_reset: z.boolean().optional(),
    confirm_link_reset: z.boolean().optional(),
  });
  // Sadece doğrulamaya giden kopyayı temizle. Kullanıcı geri dönerse formdaki girdileri hazır kalır.
  return z
    .preprocess(
      (input: z.input<typeof fields>) => ({
        ...input,
        ...(input.format === 'in_person' ? { online_url: '' } : {}),
        ...(!input.requires_registration
          ? {
              capacity: '',
              waitlist_enabled: false,
              checkin_enabled: false,
              registration_opens_at: '',
              registration_closes_at: '',
              cancel_deadline_at: '',
            }
          : {}),
      }),
      fields,
    )
    .superRefine((values, ctx) => {
      if (
        !values.requires_registration &&
        hasRegistrationSettings(event) &&
        !values.confirm_registration_reset
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirm_registration_reset'],
          message: FORM_ERROR_KEYS.required,
        });
      }
      if (values.format === 'in_person' && event?.online_url && !values.confirm_link_reset) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirm_link_reset'],
          message: FORM_ERROR_KEYS.required,
        });
      }
    });
}

export type EventFormSchema = ReturnType<typeof eventFormSchema>;
export type EventFormInput = z.input<EventFormSchema>;
export type EventFormValues = z.output<EventFormSchema>;

export function newEventDefaults(): EventFormInput {
  return {
    title: '',
    slug: '',
    summary: '',
    description: '',
    category: EVENT_CATEGORIES[EVENT_CATEGORIES.length - 1]!,
    format: 'in_person',
    starts_at: '',
    ends_at: '',
    location_name: '',
    address: '',
    city: '',
    online_url: '',
    capacity: '',
    waitlist_enabled: false,
    requires_registration: true,
    registration_mode: 'auto',
    registration_opens_at: '',
    registration_closes_at: '',
    cancel_deadline_at: '',
    visibility: 'public',
    checkin_enabled: false,
    is_sensitive_category: false,
    remove_cover: false,
  };
}

/** Mevcut etkinlik → form değerleri; açıklamanın düz metin olup olmadığı da döner. */
export function eventDefaults(event: EventDTO): {
  values: EventFormInput;
  plainDescription: boolean;
} {
  const tz = event.display_timezone;
  const description = descriptionToText(event.description_json);
  return {
    plainDescription: description.plain,
    values: {
      title: event.title,
      slug: event.slug,
      summary: event.summary ?? '',
      description: description.text,
      category: event.category as EventFormInput['category'],
      format: event.format,
      starts_at: toZonedInput(event.starts_at, tz),
      ends_at: toZonedInput(event.ends_at, tz),
      location_name: event.location_name ?? '',
      address: event.address ?? '',
      city: event.city ?? '',
      online_url: event.online_url ?? '',
      capacity: event.capacity ? String(event.capacity) : '',
      waitlist_enabled: event.waitlist_enabled,
      requires_registration: event.requires_registration,
      registration_mode: event.registration_mode,
      registration_opens_at: toZonedInput(event.registration_opens_at, tz),
      registration_closes_at: toZonedInput(event.registration_closes_at, tz),
      cancel_deadline_at: toZonedInput(event.cancel_deadline_at, tz),
      visibility: event.visibility,
      checkin_enabled: event.checkin_enabled,
      is_sensitive_category: event.is_sensitive_category ?? false,
      remove_cover: false,
    },
  };
}

/** Gövdeye doğrudan giden alanlar (form adı = gövde adı). */
const DIRECT = [
  'title',
  'slug',
  'summary',
  'category',
  'format',
  'starts_at',
  'ends_at',
  'location_name',
  'address',
  'city',
  'online_url',
  'capacity',
  'waitlist_enabled',
  'requires_registration',
  'registration_mode',
  'registration_opens_at',
  'registration_closes_at',
  'cancel_deadline_at',
  'visibility',
  'checkin_enabled',
  'is_sensitive_category',
] as const satisfies readonly (keyof EventFormValues & keyof EventPatchBody)[];

type Direct = (typeof DIRECT)[number];

const isClearable = (key: string): key is Clearable =>
  (CLEARABLE as readonly string[]).includes(key);

function visibilityExtra(values: EventFormValues, universityId: string | undefined) {
  return values.visibility === 'university' && universityId
    ? { visibility_university_id: universityId }
    : {};
}

/** Yeni etkinliğin gövdesi (kapak dosyası yüklenince `cover_file_id` çağıran ekler). */
export function createEventBody(
  values: EventFormValues,
  universityId: string | undefined,
): EventWriteBody {
  const body: Record<string, unknown> = {};
  for (const key of DIRECT) {
    if (!values.requires_registration && REGISTRATION_FIELDS.some((field) => field === key))
      continue;
    const value = values[key];
    if (value !== undefined && value !== '') body[key] = value;
  }
  const description = textToDescription(values.description);
  if (description) body.description_json = description;
  return { ...(body as unknown as EventWriteBody), ...visibilityExtra(values, universityId) };
}

/** Değişen alanların PATCH gövdesi; boşaltılan isteğe bağlı alan `clear`'a. Kapak kimliğini çağıran ekler. */
export function eventPatchBody(
  values: EventFormValues,
  dirty: Partial<Record<keyof EventFormValues, unknown>>,
  universityId: string | undefined,
): EventPatchBody {
  const body: Record<string, unknown> = {};
  const clear = new Set<Clearable>();
  const changed = (key: keyof EventFormValues) => Boolean(dirty[key]);
  for (const key of DIRECT) {
    if (key === 'online_url' && values.format === 'in_person') {
      if (changed('format') && values.confirm_link_reset) clear.add('online_url');
      continue;
    }
    if (!values.requires_registration && REGISTRATION_FIELDS.some((field) => field === key))
      continue;
    if (!changed(key)) continue;
    const value = values[key as Direct];
    if (value === undefined || value === '') {
      if (isClearable(key)) clear.add(key);
    } else {
      body[key] = value;
    }
  }
  // Kayıtlı ayarlar ancak kullanıcı kaldırmayı açıkça onayladıysa değiştirilir.
  if (
    changed('requires_registration') &&
    !values.requires_registration &&
    values.confirm_registration_reset
  ) {
    for (const field of REGISTRATION_FIELDS) {
      if (isClearable(field)) clear.add(field);
    }
    body.waitlist_enabled = false;
    body.checkin_enabled = false;
  }
  if (changed('description')) {
    const description = textToDescription(values.description);
    if (description) body.description_json = description;
    else clear.add('description_json');
  }
  if (changed('remove_cover') && values.remove_cover) clear.add('cover_file_id');
  if (changed('visibility')) Object.assign(body, visibilityExtra(values, universityId));
  return { ...(body as EventPatchBody), ...(clear.size > 0 ? { clear: [...clear] } : {}) };
}
