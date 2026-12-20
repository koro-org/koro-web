import { z } from 'zod';

import { htmlToText } from '@/features/public/text';
import type {
  ConsentProofBody,
  CreateRegistrationInputBody,
  EventFormDTO,
  FormField,
  NoticeDTO,
} from '@/lib/api/generated/model';
import { blankAsUndefined } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import { type FormFieldType, isFormFieldType } from './field-types';

/**
 * Etkinlik kayıt formu (`getEventForm`) → çizilecek alanlar + Zod şeması (saf; birim testli).
 *
 * - **Kurallar Go'nun `answers_schema`'sından** (JSON Schema 2020-12; Go yanıtları aynı belgeyle doğrular): tür,
 *   zorunluluk, uzunluk, desen, seçenekler, seçim sayısı, sayı sınırları, tarih biçimi. Kural kopyası yok; istemci
 *   yalnız erken geri bildirim verir, asıl doğrulama Go'da (telefon, URL alan adı, tarih aralığı da yalnız orada).
 * - **Çizim `schema.fields`'tan**: etiket, yardım, amaç (KVKK), seçenek metinleri (sayfa dili, yoksa `tr`).
 * - **Bilinmeyen güvenli davranır**: tanınmayan alan türü, şemada karşılığı olmayan alan, rıza metni gelmemiş rıza
 *   alanı ya da çözülemeyen JSON Schema türü çizilmez ve gönderilmez. Böyle bir alan **zorunluysa** form `blocked`
 *   olur (gönderim yok, kullanıcıya açıklama); Go zaten eksik yanıtı reddederdi.
 * - Rıza alanı (`consent`): metni `consent_notices`'tan (`purpose_code` = alanın `consent_purpose`'u); "evet"
 *   yanıtı gövdede metin kanıtını (`consents[]`) taşır (04 §E.2).
 */
/** Alan türleri sözleşmeden (`field-types.ts`; form oluşturucuyla ortak). */
export type KnownFieldType = FormFieldType;

export type RenderedField = {
  key: string;
  /** react-hook-form alan adı; Go hata konumu `body.answers.<key>` buna bağlanır. */
  name: string;
  type: KnownFieldType;
  label: string;
  help?: string;
  purpose?: string;
  required: boolean;
  options: { value: string; label: string }[];
  /** Rıza alanının metni. */
  notice?: NoticeDTO;
};

export type RegistrationValues = { answers: Record<string, unknown> };

export type RegistrationFormModel = {
  formVersionId: string;
  description?: string;
  fields: RenderedField[];
  /** Web'de doldurulamayan zorunlu alan var: form gönderilmez. */
  blocked: boolean;
  schema: z.ZodType<RegistrationValues, RegistrationValues>;
  defaults: RegistrationValues;
};

/** `answers_schema.properties.<key>`: Go'nun ürettiği alt küme (05 §14, `FormSchema.AnswersSchema`). */
type JsonProp = {
  type?: unknown;
  maxLength?: unknown;
  minLength?: unknown;
  pattern?: unknown;
  enum?: unknown;
  items?: { enum?: unknown };
  minItems?: unknown;
  maxItems?: unknown;
  const?: unknown;
  minimum?: unknown;
  maximum?: unknown;
  format?: unknown;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined;

/** Go deseni RE2'dir; JS'te derlenemeyen (ör. `(?i)`) desen istemcide atlanır, Go yine uygular. */
function safeRegExp(pattern: string): RegExp | undefined {
  try {
    return new RegExp(pattern, 'u');
  } catch {
    return undefined;
  }
}

/** react-hook-form'un onay kutusu değerini diziye çevirir (tek kutulu grupta değer ya da `false` gelir). */
function toArray(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return [value];
  return [];
}

function toNumber(value: unknown): unknown {
  if (value === '' || value === null || value === undefined) return undefined;
  if (typeof value === 'string') return Number(value.trim().replace(',', '.'));
  return value;
}

const required = { error: () => FORM_ERROR_KEYS.required };

/**
 * Seçimli zorunlu soru boş bırakılınca genel "Bir seçenek seçin." yerine öğrenciye dönük tek uyarı: "Yanıtını seç." /
 * "En az bir yanıt seç." (koro-ux `ogrenci-etkinlik-sorulari`, WEB-175). Soru adı uyarının hemen üstündeki başlıkta;
 * odak ilk seçeneğe gider (`ApiForm` `errorFocus`). Seçilen değer listede yoksa genel anahtar kalır.
 */
export const CHOICE_ERROR_KEYS = {
  one: 'registration.chooseOne',
  some: 'registration.chooseSome',
} as const;
const isBlank = (input: unknown) =>
  input === undefined ||
  input === null ||
  input === '' ||
  (Array.isArray(input) && input.length === 0);
const chooseOne = {
  error: (issue: { input?: unknown }) => (isBlank(issue.input) ? CHOICE_ERROR_KEYS.one : undefined),
};
const chooseSome = {
  error: (issue: { input?: unknown }) =>
    isBlank(issue.input) ? CHOICE_ERROR_KEYS.some : undefined,
};

function stringSchema(prop: JsonProp, isRequired: boolean): z.ZodType | null {
  const options = strings(prop.enum);
  if (options) {
    if (options.length === 0) return null;
    const choice = z.enum(options as [string, ...string[]], isRequired ? chooseOne : undefined);
    return isRequired ? choice : blankAsUndefined(choice.optional());
  }
  if (prop.format === 'date') {
    const date = z.iso.date();
    return isRequired ? date : blankAsUndefined(date.optional());
  }
  let text = z.string();
  const max = num(prop.maxLength);
  if (max !== undefined) text = text.max(max);
  const min = Math.max(isRequired ? 1 : 0, num(prop.minLength) ?? 0);
  if (min > 0) text = text.min(min);
  const pattern = typeof prop.pattern === 'string' ? safeRegExp(prop.pattern) : undefined;
  if (pattern) text = text.regex(pattern);
  return isRequired ? text : blankAsUndefined(text.optional());
}

/** Tek yanıtın Zod şeması; çözülemeyen tür → `null` (alan desteklenmiyor). */
export function answerSchema(prop: JsonProp, isRequired: boolean): z.ZodType | null {
  switch (prop.type) {
    case 'string':
      return stringSchema(prop, isRequired);
    case 'array': {
      const options = strings(prop.items?.enum) ?? [];
      if (options.length === 0) return null;
      let list = z.array(z.enum(options as [string, ...string[]]));
      const min = Math.max(isRequired ? 1 : 0, num(prop.minItems) ?? 0);
      if (min > 0) list = list.min(min, isRequired ? chooseSome : undefined);
      const max = num(prop.maxItems);
      if (max !== undefined) list = list.max(max);
      if (isRequired) return z.preprocess(toArray, list);
      // Boş seçim "yanıt yok"tur (Go da böyle sayar): gönderilmez.
      return z.preprocess((v) => {
        const a = toArray(v);
        return Array.isArray(a) && a.length === 0 ? undefined : a;
      }, list.optional());
    }
    case 'boolean':
      return isRequired || prop.const === true ? z.literal(true, required) : z.boolean().optional();
    case 'number':
    case 'integer': {
      let n = prop.type === 'integer' ? z.int() : z.number();
      const min = num(prop.minimum);
      if (min !== undefined) n = n.min(min);
      const max = num(prop.maximum);
      if (max !== undefined) n = n.max(max);
      return z.preprocess(toNumber, isRequired ? n : n.optional());
    }
    default:
      return null;
  }
}

/** Yerel metin haritası (`{tr, en}`): sayfa dili, yoksa `tr`, yoksa ilk değer. */
export function localized(
  texts: Record<string, string> | undefined,
  locale: string,
): string | undefined {
  if (!texts) return undefined;
  return texts[locale] || texts.tr || Object.values(texts).find(Boolean);
}

function render(
  field: FormField,
  notices: readonly NoticeDTO[],
  locale: string,
): Omit<RenderedField, 'required'> | null {
  if (!isFormFieldType(field.type)) return null;
  const notice =
    field.type === 'consent'
      ? notices.find((n) => n.kind === 'consent_text' && n.purpose_code === field.consent_purpose)
      : undefined;
  if (field.type === 'consent' && !notice) return null;
  return {
    key: field.key,
    name: `answers.${field.key}`,
    type: field.type,
    label: localized(field.label, locale) ?? notice?.title ?? field.key,
    help: htmlToText(localized(field.help, locale)),
    purpose: localized(field.purpose, locale),
    options: (field.options ?? [])
      .filter((o) => !o.deleted)
      .map((o) => ({ value: o.value, label: localized(o.label, locale) ?? o.value })),
    ...(notice ? { notice } : {}),
  };
}

function defaultValue(type: KnownFieldType): unknown {
  if (type === 'multi_select') return [];
  if (type === 'checkbox' || type === 'consent') return false;
  return '';
}

export function buildRegistrationForm(form: EventFormDTO, locale: string): RegistrationFormModel {
  const schema = form.answers_schema as { properties?: unknown; required?: unknown };
  const props =
    schema.properties && typeof schema.properties === 'object'
      ? (schema.properties as Record<string, JsonProp>)
      : {};
  const requiredKeys = new Set(strings(schema.required) ?? []);
  const shape: Record<string, z.ZodType> = {};
  const defaults: Record<string, unknown> = {};
  const fields: RenderedField[] = [];
  let blocked = false;
  for (const field of form.schema.fields) {
    const isRequired = field.required || requiredKeys.has(field.key);
    const rendered = render(field, form.consent_notices, locale);
    const prop = Object.hasOwn(props, field.key) ? props[field.key] : undefined;
    const answer = rendered && prop ? answerSchema(prop, isRequired) : null;
    if (!rendered || !answer) {
      if (isRequired) blocked = true;
      continue;
    }
    shape[field.key] = answer;
    defaults[field.key] = defaultValue(rendered.type);
    fields.push({ ...rendered, required: isRequired });
  }
  return {
    formVersionId: form.form_version_id,
    description: htmlToText(localized(form.schema.description, locale)),
    fields,
    blocked,
    schema: z.object({ answers: z.object(shape) }) as unknown as RegistrationFormModel['schema'],
    defaults: { answers: defaults },
  };
}

/**
 * Doğrulanmış değerler → `createRegistration` gövdesi. Yalnız çizilen alanlar gider (şema bilinmeyeni zaten atar);
 * "evet" denen her rıza alanı için metin kanıtı eklenir. Sürüm, okunan formun sürümüdür (Go eskiyse 409 verir).
 */
export function registrationBody(
  model: Pick<RegistrationFormModel, 'formVersionId' | 'fields'>,
  values: RegistrationValues,
): CreateRegistrationInputBody {
  const answers: Record<string, unknown> = {};
  const consents: ConsentProofBody[] = [];
  for (const field of model.fields) {
    const value = values.answers[field.key];
    if (value === undefined) continue;
    answers[field.key] = value;
    if (field.type === 'consent' && value === true && field.notice?.purpose_code) {
      consents.push({
        purpose_code: field.notice.purpose_code,
        notice_version_id: field.notice.notice_version_id,
        text_sha256: field.notice.body_sha256,
      });
    }
  }
  return {
    form_version_id: model.formVersionId,
    answers,
    ...(consents.length > 0 ? { consents } : {}),
  };
}
