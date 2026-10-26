import { z } from 'zod';

import { descriptionToText, textToDescription } from '@/features/events-manage/description';
import { toZonedInput } from '@/features/events-manage/datetime';
import { DEFAULT_EVENT_TIMEZONE, zonedTime } from '@/features/events-manage/event-form-model';
import {
  type OfferingBody,
  type OfferingDeliverableDTO,
  type OfferingDTO,
  ListOrgOfferingsStatus,
  OfferingBodyBlockedSponsorFlagsItem,
  type UpdateOfferingInputBody,
} from '@/lib/api/generated/model';
import {
  CreateOfferingBody,
  createOfferingBodyDeliverablesItemLabelMax,
  createOfferingBodyDeliverablesMax,
  UpdateOfferingBody,
} from '@/lib/api/generated/zod/catalog/catalog.zod';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { moneyInputSchema, moneyInputValue } from '@/lib/money';

/**
 * Teklif (paket) formu ↔ gövde (`createOffering`, `updateOffering`; WEB-012). Saf; birim testli.
 *
 * - Kurallar sözleşmeden (`CreateOfferingBody`, `UpdateOfferingBody`). KDV oranı hizmetten kopyalanır, komisyon
 *   politikadan gelir: form yalnız KDV hariç birim fiyatı alır, hiçbir tutar istemcide hesaplanmaz (06 H-6).
 * - Fiyat TL metni olarak girilir, kuruş tamsayısına basamak işlemiyle çevrilir (`moneyInputSchema`).
 * - Paket içeriği satır başına bir kalem; anahtarlar (`^[a-z][a-z0-9_]{1,40}$`, tekil) istemcide üretilir: aynı etiketli
 *   mevcut kalem anahtarını korur, yenisi `item_N`. Anahtar alıcıya gösterilmez (siparişte kopyası tutulur).
 * - Zamanlar `Europe/Istanbul`'da girilir (etkinlik formuyla aynı yardımcı). Düzenleme PATCH'i yalnız değişeni taşır;
 *   boşaltılan isteğe bağlı alan `clear`'a. Taslak dışında düzenleme yok (Go 409 `catalog.invalid_state`).
 */
const C = CreateOfferingBody.shape;
const P = UpdateOfferingBody.shape;

export const OFFERING_STATUSES = Object.values(ListOrgOfferingsStatus);
export const INVOICE_TRIGGERS = C.invoice_trigger.unwrap().options;
/** Satıcının reddettiği sponsor kategorileri: sözleşmenin enum'u (`blocked_sponsor_flags`, BE-127). */
export const SPONSOR_FLAGS = Object.values(OfferingBodyBlockedSponsorFlagsItem);
const CLEARABLE = P.clear.unwrap().element.options;
type Clearable = (typeof CLEARABLE)[number];

export const OFFERING_TIMEZONE = DEFAULT_EVENT_TIMEZONE;

const toArray = (value: unknown) =>
  Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

const optionalCount = (schema: z.ZodType<number, number>) =>
  blankAsUndefined(z.coerce.number().pipe(schema).optional());

/** Paket içeriği metni (satır başına bir kalem) → sözleşmenin kalemleri; anahtarlar mevcut kalemlerden korunur. */
export function deliverablesFromText(
  text: string,
  existing: readonly OfferingDeliverableDTO[] = [],
): OfferingDeliverableDTO[] {
  const labels = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const used = new Set<string>();
  const known = new Map<string, string>();
  for (const d of existing) if (!known.has(d.label)) known.set(d.label, d.key);
  return labels.map((label, i) => {
    let key = known.get(label);
    if (!key || used.has(key)) {
      let n = i + 1;
      while (used.has(`item_${n}`) || [...known.values()].includes(`item_${n}`)) n += 1;
      key = `item_${n}`;
    }
    used.add(key);
    return { key, label };
  });
}

export function deliverablesToText(list: readonly OfferingDeliverableDTO[]): string {
  return list.map((d) => d.label).join('\n');
}

function deliverablesSchema(existing: readonly OfferingDeliverableDTO[]) {
  return z.string().transform((text, ctx): OfferingDeliverableDTO[] => {
    const list = deliverablesFromText(text, existing);
    if (list.length === 0) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.required });
      return z.NEVER;
    }
    if (
      list.length > createOfferingBodyDeliverablesMax ||
      list.some((d) => d.label.length > createOfferingBodyDeliverablesItemLabelMax)
    ) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.tooLong });
      return z.NEVER;
    }
    return list;
  });
}

export function offeringFormSchema(existing: readonly OfferingDeliverableDTO[] = []) {
  const tz = OFFERING_TIMEZONE;
  return z.object({
    service_id: C.service_id,
    title: filled(C.title),
    description: z.string(),
    deliverables: deliverablesSchema(existing),
    unit_price_amount: moneyInputSchema(C.unit_price_amount),
    quantity_total: optionalCount(C.quantity_total.unwrap()),
    per_buyer_limit: optionalCount(C.per_buyer_limit.unwrap()),
    event_id: blankAsUndefined(C.event_id.unwrap().optional()),
    default_payee_id: blankAsUndefined(C.default_payee_id.unwrap().optional()),
    sales_start_at: zonedTime(tz, false),
    sales_end_at: zonedTime(tz, false),
    fulfil_by: zonedTime(tz, false),
    invoice_trigger: C.invoice_trigger.unwrap(),
    requires_university_approval: z.boolean(),
    blocked_sponsor_flags: z.preprocess(toArray, C.blocked_sponsor_flags.unwrap()),
  });
}

export type OfferingFormSchema = ReturnType<typeof offeringFormSchema>;
export type OfferingFormInput = z.input<OfferingFormSchema>;
export type OfferingFormValues = z.output<OfferingFormSchema>;

export function newOfferingDefaults(): OfferingFormInput {
  return {
    service_id: '',
    title: '',
    description: '',
    deliverables: '',
    unit_price_amount: '',
    quantity_total: '',
    per_buyer_limit: '',
    event_id: '',
    default_payee_id: '',
    sales_start_at: '',
    sales_end_at: '',
    fulfil_by: '',
    invoice_trigger: 'on_fulfillment',
    requires_university_approval: false,
    blocked_sponsor_flags: [],
  };
}

/** Mevcut taslak → form değerleri; açıklamanın düz metin olup olmadığı da döner. */
export function offeringDefaults(offering: OfferingDTO): {
  values: OfferingFormInput;
  plainDescription: boolean;
} {
  const tz = OFFERING_TIMEZONE;
  const a = offering.approval;
  const description = descriptionToText(offering.description_json);
  const count = (n: number | null | undefined) => (n ? String(n) : '');
  return {
    plainDescription: description.plain,
    values: {
      service_id: offering.service.service_id,
      title: offering.title,
      description: description.text,
      deliverables: deliverablesToText(offering.deliverables),
      unit_price_amount: moneyInputValue(offering.unit_price_amount),
      quantity_total: count(a?.quantity_total),
      per_buyer_limit: count(offering.per_buyer_limit),
      event_id: offering.event?.event_id ?? '',
      default_payee_id: a?.default_payee_id ?? '',
      sales_start_at: toZonedInput(offering.sales_start_at, tz),
      sales_end_at: toZonedInput(offering.sales_end_at, tz),
      fulfil_by: toZonedInput(offering.fulfil_by, tz),
      invoice_trigger: a?.invoice_trigger ?? 'on_fulfillment',
      requires_university_approval: a?.requires_university_approval ?? false,
      blocked_sponsor_flags: a?.blocked_sponsor_flags ?? [],
    },
  };
}

/** Gövdeye aynı adla giden alanlar. */
const DIRECT = [
  'service_id',
  'title',
  'deliverables',
  'unit_price_amount',
  'quantity_total',
  'per_buyer_limit',
  'event_id',
  'default_payee_id',
  'sales_start_at',
  'sales_end_at',
  'fulfil_by',
  'invoice_trigger',
  'requires_university_approval',
  'blocked_sponsor_flags',
] as const satisfies readonly (keyof OfferingFormValues & keyof UpdateOfferingInputBody)[];

const isClearable = (key: string): key is Clearable =>
  (CLEARABLE as readonly string[]).includes(key);

const isEmpty = (value: unknown) =>
  value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

/** Yeni teklifin gövdesi (taslak). Boş isteğe bağlı alan gönderilmez (Go varsayılanı: varsayılan alacaklı vb.). */
export function createOfferingBody(values: OfferingFormValues): OfferingBody {
  const body: Record<string, unknown> = {};
  for (const key of DIRECT) {
    const value = values[key];
    if (!isEmpty(value)) body[key] = value;
  }
  const description = textToDescription(values.description);
  if (description) body.description_json = description;
  return body as unknown as OfferingBody;
}

/** Değişen alanların PATCH gövdesi; boşaltılan isteğe bağlı alan `clear`'a. */
export function offeringPatchBody(
  values: OfferingFormValues,
  dirty: Partial<Record<keyof OfferingFormValues, unknown>>,
): UpdateOfferingInputBody {
  const body: Record<string, unknown> = {};
  const clear = new Set<Clearable>();
  for (const key of DIRECT) {
    if (!dirty[key]) continue;
    const value = values[key];
    if (isEmpty(value) && isClearable(key)) clear.add(key);
    else body[key] = value;
  }
  if (dirty.description) {
    const description = textToDescription(values.description);
    if (description) body.description_json = description;
    else clear.add('description_json');
  }
  return {
    ...(body as UpdateOfferingInputBody),
    ...(clear.size > 0 ? { clear: [...clear] } : {}),
  };
}
