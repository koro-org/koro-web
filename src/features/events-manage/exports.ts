import { localized } from '@/features/registration/form-model';
import { EXPORT_BASE_FIELDS } from '@/lib/api/generated/contract-rules';
import type { EventFormDTO } from '@/lib/api/generated/model';

/**
 * Dışa aktarma sütunları (WEB-010; saf). Kayıt sütunları sözleşmenin taban sütun listesidir
 * (`x-koro-export-base-fields` → `EXPORT_BASE_FIELDS`, `scripts/gen-contract.mjs`; belgesel, şemada desen yok: kural
 * Go'da authz sonrası); yanıt sütunları etkinliğin yayımlanmış formundan `answers.<anahtar>` (rıza alanları hariç).
 * Özel nitelikli yanıtlar hiç dışa aktarılmaz: Go hangi yanıtın özel nitelikli olduğunu bilir ve öyle bir sütunu 422
 * ile reddeder (alan hatası formda görünür). E-posta sütunu yoktur.
 */
export { EXPORT_BASE_FIELDS };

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
