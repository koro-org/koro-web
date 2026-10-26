import { z } from 'zod';

import type {
  AdminUpdateServiceInputBody,
  CatalogServiceBody,
  CatalogServiceDTO,
} from '@/lib/api/generated/model';
import {
  AdminCreateServiceBody,
  AdminUpdateServiceBody,
} from '@/lib/api/generated/zod/catalog/catalog.zod';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Hizmet türü formunun değerleri ↔ gövde (03 §5.14 `catalog.service.manage`: pad + finans; WEB-015; saf, birim testli).
 * Kurallar sözleşmeden (`AdminCreateServiceBody`/`AdminUpdateServiceBody`). KDV oranı **baz puan** tamsayısıdır
 * (2000 = %20; kayan nokta ya da yüzde çevirisi yok, gösterim `formatRateBp`). Hak şablonu (`entitlement_template`,
 * yalnız `platform_native`) JSON nesnesi olarak girilir. Mali müşavir onayı (`accounting_reviewed*`) yalnız finans
 * yöneticisinindir (k23): form alanı ipucuyla gösterilir, Go yine denetler; KDV profili değişince onay düşer (Go).
 * Güncellemede yalnız değişen alanlar gider; isteğe bağlı metin boşaltılırsa `clear` listesine girer.
 */
const C = AdminCreateServiceBody.shape;
const U = AdminUpdateServiceBody.shape;

export const SERVICE_CATEGORIES = C.category.options;
export const FULFILLMENT_TYPES = C.fulfillment_type.options;
export const VAT_CLASSES = C.vat_class.unwrap().options;

const int = <T extends z.ZodType<number, number>>(schema: T) =>
  blankAsUndefined(z.coerce.number().pipe(schema).optional());

const template = z.string().transform((value, ctx): Record<string, unknown> | undefined => {
  if (!value.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // aşağıda biçim hatası
  }
  ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.format });
  return z.NEVER;
});

const shared = {
  name: filled(C.name),
  category: C.category,
  description: z.string().pipe(U.description.unwrap()),
  invoice_description: z.string().pipe(U.invoice_description.unwrap()),
  default_vat_rate_bp: int(C.default_vat_rate_bp.unwrap()),
  vat_class: C.vat_class.unwrap(),
  vat_exemption_code: z.string().pipe(U.vat_exemption_code.unwrap()),
  vat_withholding_code: z.string().pipe(U.vat_withholding_code.unwrap()),
  vat_withholding_num: int(C.vat_withholding_num.unwrap()),
  vat_withholding_den: int(C.vat_withholding_den.unwrap()),
  entitlement_template: template,
  active: z.boolean(),
  accounting_reviewed: z.boolean(),
  accounting_reviewed_ref: z.string().pipe(U.accounting_reviewed_ref.unwrap()),
};

export const createServiceSchema = z.object({
  code: filled(C.code),
  fulfillment_type: C.fulfillment_type,
  ...shared,
});

export const updateServiceSchema = z.object(shared);

export type ServiceInput = z.input<typeof updateServiceSchema>;
type ServiceValues = z.output<typeof updateServiceSchema>;

export function serviceDefaults(s?: CatalogServiceDTO): ServiceInput {
  return {
    name: s?.name ?? '',
    category: (s?.category ?? undefined) as ServiceInput['category'],
    description: s?.description ?? '',
    invoice_description: s?.invoice_description ?? '',
    default_vat_rate_bp: s ? String(s.default_vat_rate_bp) : '',
    vat_class: s?.vat_class ?? 'standard',
    vat_exemption_code: s?.vat_exemption_code ?? '',
    vat_withholding_code: s?.vat_withholding_code ?? '',
    vat_withholding_num: s?.vat_withholding_num ? String(s.vat_withholding_num) : '',
    vat_withholding_den: s?.vat_withholding_den ? String(s.vat_withholding_den) : '',
    entitlement_template: s?.entitlement_template ? JSON.stringify(s.entitlement_template) : '',
    active: s?.active ?? true,
    accounting_reviewed: Boolean(s?.accounting_reviewed_at),
    accounting_reviewed_ref: s?.accounting_reviewed_ref ?? '',
  };
}

const text = (value: string) => (value.trim() ? value.trim() : undefined);

/** Yeni hizmetin gövdesi: boş isteğe bağlı alanlar gönderilmez; müşavir alanları yalnız `withReview` ise. */
export function createServiceBody(
  values: z.output<typeof createServiceSchema>,
  withReview: boolean,
): CatalogServiceBody {
  return {
    code: values.code,
    fulfillment_type: values.fulfillment_type,
    name: values.name,
    category: values.category,
    vat_class: values.vat_class,
    active: values.active,
    ...(text(values.description) ? { description: text(values.description) } : {}),
    ...(text(values.invoice_description)
      ? { invoice_description: text(values.invoice_description) }
      : {}),
    ...(values.default_vat_rate_bp !== undefined
      ? { default_vat_rate_bp: values.default_vat_rate_bp }
      : {}),
    ...(text(values.vat_exemption_code)
      ? { vat_exemption_code: text(values.vat_exemption_code) }
      : {}),
    ...(text(values.vat_withholding_code)
      ? { vat_withholding_code: text(values.vat_withholding_code) }
      : {}),
    ...(values.vat_withholding_num !== undefined
      ? { vat_withholding_num: values.vat_withholding_num }
      : {}),
    ...(values.vat_withholding_den !== undefined
      ? { vat_withholding_den: values.vat_withholding_den }
      : {}),
    ...(values.entitlement_template ? { entitlement_template: values.entitlement_template } : {}),
    ...(withReview
      ? {
          accounting_reviewed: values.accounting_reviewed,
          ...(text(values.accounting_reviewed_ref)
            ? { accounting_reviewed_ref: text(values.accounting_reviewed_ref) }
            : {}),
        }
      : {}),
  };
}

type Clearable = NonNullable<AdminUpdateServiceInputBody['clear']>[number];

/** Gövde alanı → `clear` listesindeki adı (sözleşme: `description_tr`, `invoice_description_tr`). */
const CLEAR: Partial<Record<keyof ServiceValues, Clearable>> = {
  description: 'description_tr',
  invoice_description: 'invoice_description_tr',
  vat_exemption_code: 'vat_exemption_code',
  vat_withholding_code: 'vat_withholding_code',
  accounting_reviewed_ref: 'accounting_reviewed_ref',
};

const REVIEW: readonly (keyof ServiceValues)[] = ['accounting_reviewed', 'accounting_reviewed_ref'];

/** Güncellemenin gövdesi: yalnız değişen alanlar; boşaltılan isteğe bağlı metin `clear`'e. */
export function updateServiceBody(
  values: ServiceValues,
  dirty: Partial<Record<keyof ServiceValues, unknown>>,
  withReview: boolean,
): AdminUpdateServiceInputBody {
  const body: Record<string, unknown> = {};
  const clear: Clearable[] = [];
  for (const key of Object.keys(values) as (keyof ServiceValues)[]) {
    if (!dirty[key] || (!withReview && REVIEW.includes(key))) continue;
    const value = values[key];
    const clearAs = CLEAR[key];
    if (clearAs && typeof value === 'string') {
      if (value.trim()) body[key] = value.trim();
      else clear.push(clearAs);
      continue;
    }
    if (value !== undefined) body[key] = value;
  }
  if (clear.length > 0) body.clear = clear;
  return body as AdminUpdateServiceInputBody;
}
