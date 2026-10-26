import { z } from 'zod';

import {
  FORM_FIELD_TYPES,
  type FormFieldType,
  isFormFieldType,
} from '@/features/registration/field-types';
import {
  FormFieldConsentPurpose,
  type FormFieldValidation,
  type FormSchema,
} from '@/lib/api/generated/model';
import {
  putEventFormDraftBodyDraftSchemaFieldsItemKeyRegExp as KEY_RE,
  putEventFormDraftBodyDraftSchemaFieldsItemOptionsItemValueRegExp as OPTION_VALUE_RE,
  putEventFormDraftBodyDraftSchemaFieldsItemOptionsMax as MAX_OPTIONS,
  putEventFormDraftBodyDraftSchemaFieldsItemValidationAllowedHostsMax as MAX_HOSTS,
  putEventFormDraftBodyDraftSchemaFieldsMax as MAX_FIELDS,
} from '@/lib/api/generated/zod/events/events.zod';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Form oluşturucunun modeli (WEB-010): Go form şeması (`FormSchema`, `getEventFormDraft`) ↔ düzenleme değerleri
 * (react-hook-form). Saf; birim testli.
 *
 * - **Alan türleri sözleşmeden** (`FORM_FIELD_TYPES`, kayıt formuyla ortak). Türün aldığı doğrulama kuralları, seçenek
 *   alıp almadığı ve rıza amacı sözleşmenin alan açıklamalarından tek tabloda (`VALIDATION_KEYS`, `SELECTABLE`,
 *   `CONSENT_PURPOSES`); Go şemayı katı denetler (bilinmeyen özellik, türün almadığı kural 422) ve asıl karar onundur.
 * - **Veri kaybı yok:** tanınmayan türdeki alan (sözleşmeden yeni Go) düzenlenemez, olduğu gibi (`extra`, ham JSON)
 *   geri gönderilir; tanınan alanın bilinmeyen özellikleri ve doğrulama anahtarları da korunur.
 * - **Kararlılık:** yayımlanmış sürümdeki alanın anahtarı ve türü, yayımlanmış seçeneğin değeri
 *   değiştirilmez (Go: aynı anahtar başka türle 422 `events.form_incompatible`; seçenek değeri eski yanıtların
 *   anahtarıdır). Var olan seçenek silinmez, `deleted` işaretlenir (eski yanıtlar etiketini korur).
 * - Metinler `tr` (zorunlu) + `en`; boş dil gönderilmez. Rıza alanı isteğe bağlıdır (Go: zorunlu rıza alanı 422).
 */
export { FORM_FIELD_TYPES, MAX_FIELDS, MAX_HOSTS, MAX_OPTIONS };

type ValidationKey = keyof FormFieldValidation;

export const VALIDATION_KEYS = {
  short_text: ['min_length', 'max_length', 'pattern'],
  long_text: ['min_length', 'max_length'],
  single_select: [],
  multi_select: ['min_select', 'max_select'],
  checkbox: [],
  number: ['integer', 'min', 'max'],
  url: ['allowed_hosts'],
  phone: [],
  date: ['min_date', 'max_date'],
  consent: [],
} as const satisfies Record<FormFieldType, readonly ValidationKey[]>;

export const SELECTABLE: readonly FormFieldType[] = ['single_select', 'multi_select'];

/** Kayıt başına rıza amacı: sözleşmenin enum'u (`FormField.consent_purpose`, BE-127). */
export const CONSENT_PURPOSES = Object.values(FormFieldConsentPurpose);

const NUMERIC_KEYS = [
  'min_length',
  'max_length',
  'min',
  'max',
  'min_select',
  'max_select',
] as const;
const KNOWN_VALIDATION_KEYS: readonly ValidationKey[] = [
  ...NUMERIC_KEYS,
  'pattern',
  'integer',
  'min_date',
  'max_date',
  'allowed_hosts',
];
const KNOWN_FIELD_KEYS = [
  'key',
  'type',
  'label',
  'help',
  'purpose',
  'required',
  'options',
  'validation',
  'consent_purpose',
] as const;

export type LocalInput = { tr: string; en: string };

export type BuilderOption = {
  value: string;
  label: LocalInput;
  deleted: boolean;
  /** Yayımlanmış sürümde var: değeri değişmez, silinmez (`deleted`). */
  existing: boolean;
  /** Bilinmeyen özellikler (JSON). */
  extra: string;
};

export type BuilderValidation = {
  min_length: string;
  max_length: string;
  pattern: string;
  integer: boolean;
  min: string;
  max: string;
  min_select: string;
  max_select: string;
  min_date: string;
  max_date: string;
  /** Satır başına bir alan adı. */
  allowed_hosts: string;
};

export type BuilderField = {
  key: string;
  type: string;
  /** Tür tanınıyor: düzenlenebilir. Tanınmayan alan olduğu gibi korunur. */
  editable: boolean;
  /** Yayımlanmış sürümde var: anahtar ve tür değişmez. */
  existing: boolean;
  label: LocalInput;
  help: LocalInput;
  purpose: LocalInput;
  required: boolean;
  consent_purpose: string;
  options: BuilderOption[];
  validation: BuilderValidation;
  /** Tanınan alanda bilinmeyen özellikler; tanınmayan alanda alanın tamamı (JSON). */
  extra: string;
};

export type BuilderValues = {
  draft_schema: { description: LocalInput; fields: BuilderField[] };
  /** Şemanın bilinmeyen üst düzey özellikleri (JSON). */
  schemaExtra: string;
};

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

function parseJson(text: string): Json {
  try {
    const value: unknown = JSON.parse(text || '{}');
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
}

function omit(source: Json, keys: readonly string[]): Json {
  return Object.fromEntries(Object.entries(source).filter(([k]) => !keys.includes(k)));
}

function toLocal(value: unknown): LocalInput {
  const texts = isObject(value) ? value : {};
  const get = (k: string) => (typeof texts[k] === 'string' ? (texts[k] as string) : '');
  return { tr: get('tr'), en: get('en') };
}

function fromLocal(value: LocalInput): Record<string, string> | undefined {
  const out = Object.fromEntries(
    (['tr', 'en'] as const).map((k) => [k, value[k].trim()] as const).filter(([, v]) => v !== ''),
  );
  return Object.keys(out).length > 0 ? out : undefined;
}

const str = (v: unknown) => (typeof v === 'number' || typeof v === 'string' ? String(v) : '');

const emptyLocal = (): LocalInput => ({ tr: '', en: '' });

const emptyValidation = (): BuilderValidation => ({
  min_length: '',
  max_length: '',
  pattern: '',
  integer: false,
  min: '',
  max: '',
  min_select: '',
  max_select: '',
  min_date: '',
  max_date: '',
  allowed_hosts: '',
});

function validationIn(value: unknown): { inputs: BuilderValidation; extra: Json } {
  const v = isObject(value) ? value : {};
  return {
    inputs: {
      min_length: str(v.min_length),
      max_length: str(v.max_length),
      pattern: typeof v.pattern === 'string' ? v.pattern : '',
      integer: v.integer === true,
      min: str(v.min),
      max: str(v.max),
      min_select: str(v.min_select),
      max_select: str(v.max_select),
      min_date: typeof v.min_date === 'string' ? v.min_date : '',
      max_date: typeof v.max_date === 'string' ? v.max_date : '',
      allowed_hosts: Array.isArray(v.allowed_hosts)
        ? v.allowed_hosts.filter((h): h is string => typeof h === 'string').join('\n')
        : '',
    },
    extra: omit(v, KNOWN_VALIDATION_KEYS),
  };
}

/** Yayımlanmış sürümün alanları: anahtar → seçenek değerleri (kilitlenecek olanlar). */
type Published = ReadonlyMap<string, ReadonlySet<string>>;

function publishedOf(schema: FormSchema | null | undefined): Published {
  const fields = Array.isArray(schema?.fields) ? schema.fields : [];
  return new Map(
    fields.map((f) => [f.key, new Set((f.options ?? []).map((o) => o.value))] as const),
  );
}

function fieldIn(raw: unknown, published: Published): BuilderField {
  const f = isObject(raw) ? raw : {};
  const key = typeof f.key === 'string' ? f.key : '';
  const publishedOptions = published.get(key);
  const base = {
    key,
    type: typeof f.type === 'string' ? f.type : '',
    existing: publishedOptions !== undefined,
  };
  if (!isFormFieldType(f.type)) {
    return {
      ...base,
      editable: false,
      label: toLocal(f.label),
      help: emptyLocal(),
      purpose: emptyLocal(),
      required: f.required === true,
      consent_purpose: '',
      options: [],
      validation: emptyValidation(),
      extra: JSON.stringify(f),
    };
  }
  const validation = validationIn(f.validation);
  const extra = omit(f, KNOWN_FIELD_KEYS);
  if (Object.keys(validation.extra).length > 0) extra.validation = validation.extra;
  return {
    ...base,
    editable: true,
    label: toLocal(f.label),
    help: toLocal(f.help),
    purpose: toLocal(f.purpose),
    required: f.required === true,
    consent_purpose: typeof f.consent_purpose === 'string' ? f.consent_purpose : '',
    options: (Array.isArray(f.options) ? f.options : []).filter(isObject).map((o) => ({
      value: typeof o.value === 'string' ? o.value : '',
      label: toLocal(o.label),
      deleted: o.deleted === true,
      existing: typeof o.value === 'string' && Boolean(publishedOptions?.has(o.value)),
      extra: JSON.stringify(omit(o, ['value', 'label', 'deleted'])),
    })),
    validation: validation.inputs,
    extra: JSON.stringify(extra),
  };
}

/**
 * Go şeması (taslak) → düzenleme değerleri. `published`: güncel yayımlanmış sürüm (`getEventForm`); onda bulunan
 * alanın anahtarı/türü ve seçeneğin değeri kilitlenir (yalnız taslakta olan serbestçe düzeltilir).
 */
export function toBuilderValues(schema: FormSchema, published?: FormSchema | null): BuilderValues {
  const raw = schema as unknown as Json;
  const locked = publishedOf(published);
  return {
    draft_schema: {
      description: toLocal(raw.description),
      fields: (Array.isArray(raw.fields) ? raw.fields : []).map((f) => fieldIn(f, locked)),
    },
    schemaExtra: JSON.stringify(omit(raw, ['schema_version', 'description', 'fields'])),
  };
}

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.trim().replace(',', '.')));

function validationOut(type: FormFieldType, v: BuilderValidation, extra: unknown) {
  const out: Json = isObject(extra) ? { ...extra } : {};
  for (const key of VALIDATION_KEYS[type] as readonly ValidationKey[]) {
    if (key === 'integer') {
      if (v.integer) out.integer = true;
    } else if (key === 'allowed_hosts') {
      const hosts = v.allowed_hosts
        .split(/[\n,]/)
        .map((h) => h.trim())
        .filter(Boolean);
      if (hosts.length > 0) out.allowed_hosts = hosts;
    } else if ((NUMERIC_KEYS as readonly string[]).includes(key)) {
      const n = num(v[key as (typeof NUMERIC_KEYS)[number]]);
      if (n !== undefined) out[key] = n;
    } else {
      const s = v[key as 'pattern' | 'min_date' | 'max_date'].trim();
      if (s) out[key] = s;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function fieldOut(f: BuilderField): Json {
  if (!f.editable || !isFormFieldType(f.type)) return parseJson(f.extra);
  const type = f.type;
  const { validation: validationExtra, ...extra } = parseJson(f.extra);
  const out: Json = {
    ...extra,
    key: f.key.trim(),
    type,
    required: type === 'consent' ? false : f.required,
  };
  const label = fromLocal(f.label);
  const help = fromLocal(f.help);
  const purpose = fromLocal(f.purpose);
  if (label) out.label = label;
  if (help) out.help = help;
  if (purpose) out.purpose = purpose;
  if (SELECTABLE.includes(type)) {
    out.options = f.options.map((o) => ({
      ...parseJson(o.extra),
      value: o.value.trim(),
      label: fromLocal(o.label) ?? {},
      ...(o.deleted ? { deleted: true } : {}),
    }));
  }
  if (type === 'consent') out.consent_purpose = f.consent_purpose;
  const validation = validationOut(type, f.validation, validationExtra);
  if (validation) out.validation = validation;
  return out;
}

/** Düzenleme değerleri → `putEventFormDraft` gövdesinin şeması. */
export function toDraftSchema(values: BuilderValues): FormSchema {
  const description = fromLocal(values.draft_schema.description);
  return {
    ...parseJson(values.schemaExtra),
    schema_version: 1,
    ...(description ? { description } : {}),
    fields: values.draft_schema.fields.map(fieldOut),
  } as unknown as FormSchema;
}

/** Yeni alan: türün adından türetilmiş, formda kullanılmayan anahtar (`short_text_2` …). */
export function newField(type: FormFieldType, usedKeys: readonly string[]): BuilderField {
  let n = 1;
  while (usedKeys.includes(`${type}_${n}`)) n += 1;
  return {
    key: `${type}_${n}`,
    type,
    editable: true,
    existing: false,
    label: emptyLocal(),
    help: emptyLocal(),
    purpose: emptyLocal(),
    required: false,
    consent_purpose: type === 'consent' ? (CONSENT_PURPOSES[0] ?? '') : '',
    options: [],
    validation: emptyValidation(),
    extra: '{}',
  };
}

export function newOption(usedValues: readonly string[]): BuilderOption {
  let n = 1;
  while (usedValues.includes(`secenek-${n}`)) n += 1;
  return {
    value: `secenek-${n}`,
    label: emptyLocal(),
    deleted: false,
    existing: false,
    extra: '{}',
  };
}

/**
 * Oluşturucu formunun Zod şeması: erken geri bildirim (anahtar/seçenek değeri biçimi, Türkçe etiket, tekrarlanan
 * anahtar, sayı alanları, sınırlar; hepsi sözleşmeden ya da sözleşme açıklamasından). Asıl doğrulama Go'da.
 */
export const DUPLICATE_KEY_ERROR = 'formBuilder.errors.duplicateKey';

const local = z.object({ tr: z.string(), en: z.string() });
const option = z.object({
  value: z.string(),
  label: local,
  deleted: z.boolean(),
  existing: z.boolean(),
  extra: z.string(),
});
const validation = z.object({
  min_length: z.string(),
  max_length: z.string(),
  pattern: z.string(),
  integer: z.boolean(),
  min: z.string(),
  max: z.string(),
  min_select: z.string(),
  max_select: z.string(),
  min_date: z.string(),
  max_date: z.string(),
  allowed_hosts: z.string(),
});

const field = z
  .object({
    key: z.string(),
    type: z.string(),
    editable: z.boolean(),
    existing: z.boolean(),
    label: local,
    help: local,
    purpose: local,
    required: z.boolean(),
    consent_purpose: z.string(),
    options: z.array(option).max(MAX_OPTIONS),
    validation,
    extra: z.string(),
  })
  .superRefine((f, ctx) => {
    if (!f.editable || !isFormFieldType(f.type)) return;
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    if (!KEY_RE.test(f.key.trim())) issue(['key'], FORM_ERROR_KEYS.format);
    if (f.type !== 'consent' && !f.label.tr.trim())
      issue(['label', 'tr'], FORM_ERROR_KEYS.required);
    if (
      f.type === 'consent' &&
      !(CONSENT_PURPOSES as readonly string[]).includes(f.consent_purpose)
    )
      issue(['consent_purpose'], FORM_ERROR_KEYS.choose);
    if (SELECTABLE.includes(f.type)) {
      f.options.forEach((o, i) => {
        if (!OPTION_VALUE_RE.test(o.value.trim())) {
          issue(['options', i, 'value'], FORM_ERROR_KEYS.format);
        }
        if (!o.label.tr.trim()) issue(['options', i, 'label', 'tr'], FORM_ERROR_KEYS.required);
      });
    }
    for (const key of NUMERIC_KEYS) {
      if (!(VALIDATION_KEYS[f.type] as readonly string[]).includes(key)) continue;
      const n = num(f.validation[key]);
      if (n !== undefined && !Number.isFinite(n))
        issue(['validation', key], FORM_ERROR_KEYS.format);
    }
  });

export const builderSchema = z.object({
  draft_schema: z.object({
    description: local,
    fields: z
      .array(field)
      .max(MAX_FIELDS)
      .superRefine((fields, ctx) => {
        const seen = new Set<string>();
        fields.forEach((f, i) => {
          const key = f.key.trim();
          if (seen.has(key)) {
            ctx.addIssue({ code: 'custom', path: [i, 'key'], message: DUPLICATE_KEY_ERROR });
          }
          seen.add(key);
        });
      }),
  }),
  schemaExtra: z.string(),
});
