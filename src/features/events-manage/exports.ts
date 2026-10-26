import { localized } from '@/features/registration/form-model';
import type { EventFormDTO } from '@/lib/api/generated/model';

/**
 * Dışa aktarma sütunları (WEB-010; saf). Kayıt sütunları sözleşmenin `createEventExport` açıklamasındaki izin
 * listesidir (sözleşmede enum yok: BE önerisi, ticket); yanıt sütunları etkinliğin yayımlanmış formundan
 * `answers.<anahtar>` (rıza alanları hariç). Özel nitelikli yanıtlar hiç dışa aktarılmaz: Go hangi yanıtın özel
 * nitelikli olduğunu bilir ve öyle bir sütunu 422 ile reddeder (alan hatası formda görünür). E-posta sütunu yoktur.
 */
export const EXPORT_BASE_FIELDS = [
  'registration_id',
  'status',
  'source',
  'created_at',
  'confirmed_at',
  'waitlisted_at',
  'checked_in_at',
  'cancelled_at',
  'first_name',
  'last_name',
  'university',
  'department',
  'class_year',
] as const;

export type ExportBaseField = (typeof EXPORT_BASE_FIELDS)[number];

export const ANSWER_FIELD_PREFIX = 'answers.';

export function exportAnswerFields(
  form: Pick<EventFormDTO, 'schema'> | null,
  locale: string,
): { value: string; label: string }[] {
  return (form?.schema.fields ?? [])
    .filter((f) => f.type !== 'consent')
    .map((f) => ({
      value: `${ANSWER_FIELD_PREFIX}${f.key}`,
      label: localized(f.label, locale) ?? f.key,
    }));
}
