import { PutEventFormDraftBody } from '@/lib/api/generated/zod/events/events.zod';

/**
 * Etkinlik formu alan türleri **sözleşmeden** (Go `events.FieldTypes`; `FormField.type` enum'u): kayıt formu
 * (`form-model.ts`, WEB-005) ve form oluşturucu (`features/form-builder`, WEB-010) aynı listeyi kullanır. Go yeni tür
 * eklerse `npm run api:sync` listeyi büyütür; çizen kodun `switch`'i (`never` denetimi) karar ister. Çalışma anında
 * listede olmayan tür (sözleşmeden yeni Go) kayıt formunda çizilmez, oluşturucuda olduğu gibi korunur.
 */
export const FORM_FIELD_TYPES =
  PutEventFormDraftBody.shape.draft_schema.shape.fields.element.shape.type.options;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export function isFormFieldType(type: unknown): type is FormFieldType {
  return typeof type === 'string' && (FORM_FIELD_TYPES as readonly string[]).includes(type);
}
