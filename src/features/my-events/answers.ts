import { localized } from '@/features/registration/form-model';
import type { EventFormDTO, FormSchema } from '@/lib/api/generated/model';

/**
 * Kaydın yanıtları → gösterilecek satırlar (saf; birim testli). Etiket ve seçenek metinleri yanıtların verildiği form
 * sürümünden (`answered_form.schema`, BE-122; sonraki sürüm değiştirmez), o yoksa etkinliğin güncel formundan; formda
 * olmayan anahtar kendi adıyla, bilinmeyen seçenek değeriyle gösterilir. Rıza yanıtları (`consent_snapshot`: amaç →
 * evet/hayır) güncel formun rıza metni başlığıyla (sürüm yanıtı rıza metni taşımaz).
 */
export type AnswerValue = { kind: 'text'; text: string } | { kind: 'bool'; value: boolean };
export type AnswerRow = { key: string; label: string; value: AnswerValue };

function display(value: unknown, options: Map<string, string>): AnswerValue | null {
  if (typeof value === 'boolean') return { kind: 'bool', value };
  if (typeof value === 'number') return { kind: 'text', text: String(value) };
  if (typeof value === 'string')
    return value ? { kind: 'text', text: options.get(value) ?? value } : null;
  if (Array.isArray(value)) {
    const items = value.filter((v): v is string => typeof v === 'string');
    return items.length > 0
      ? { kind: 'text', text: items.map((v) => options.get(v) ?? v).join(', ') }
      : null;
  }
  return null;
}

export function answerRows(
  form: { schema: FormSchema } | null | undefined,
  answers: Record<string, unknown> | undefined,
  locale: string,
): AnswerRow[] {
  if (!answers) return [];
  const fields = new Map((form?.schema.fields ?? []).map((f) => [f.key, f]));
  const order = [...fields.keys()];
  const keys = Object.keys(answers).sort(
    (a, b) => (order.indexOf(a) + 1 || Infinity) - (order.indexOf(b) + 1 || Infinity),
  );
  return keys.flatMap((key) => {
    const field = fields.get(key);
    const options = new Map(
      (field?.options ?? []).map((o) => [o.value, localized(o.label, locale) ?? o.value]),
    );
    const value = display(answers[key], options);
    if (!value) return [];
    return [{ key, label: localized(field?.label, locale) ?? key, value }];
  });
}

/** Yanıt etiketlerinin kaynağı: yanıtlanan form sürümü, yoksa güncel form. */
export function answerLabels(
  answeredForm: { schema: FormSchema } | undefined,
  currentForm: { schema: FormSchema } | null | undefined,
): { schema: FormSchema } | null {
  return answeredForm ?? currentForm ?? null;
}

/** Güncel form gerekli mi: yanıtlanan sürüm yoksa ya da rıza başlıkları gösterilecekse. */
export function needsCurrentForm(registration: {
  answered_form?: unknown;
  consent_snapshot?: Record<string, boolean>;
}): boolean {
  return !registration.answered_form || Object.keys(registration.consent_snapshot ?? {}).length > 0;
}

export function consentRows(
  form: Pick<EventFormDTO, 'consent_notices'> | null | undefined,
  snapshot: Record<string, boolean> | undefined,
): AnswerRow[] {
  if (!snapshot) return [];
  return Object.entries(snapshot).map(([purpose, value]) => ({
    key: purpose,
    label: form?.consent_notices.find((n) => n.purpose_code === purpose)?.title ?? purpose,
    value: { kind: 'bool', value: value === true },
  }));
}
