import { ApiError } from '@/lib/api/http';
import { type HasKey, problemMessageKey } from '@/lib/api/problems';

import { FORM_ERROR_KEYS } from './zod-messages';

/**
 * Go'nun RFC 9457 yanıtını forma dağıtır (saf fonksiyon; birim testli):
 * - `errors[].location` `body.<alan>` biçimindedir (`body.consents[0].text_sha256` → `consents`); formda o ad
 *   varsa hata o alana yazılır,
 * - alana bağlanamayan her şey (alan hatası olmayan sorun, bilinmeyen konum) form düzeyindeki iletiye düşer.
 *
 * İletiler çeviri anahtarıdır. Alanın iletisi, sorun kodunun kendi çevirisi varsa odur (ör.
 * `errors.identity.weak_password`); genel doğrulama hatasında `forms.errors.invalid`. Go'nun `errors[].message`
 * metni (İngilizce, teknik) gösterilmez ve istemci yanıta ek ipucu (ör. "bu e-posta kayıtlı") eklemez.
 */
export type FieldIssue = { field: string; messageKey: string };

export type ProblemOutcome = {
  /** Form düzeyinde gösterilecek ileti; tüm hatalar alanlara dağıldıysa yok. */
  formMessageKey?: string;
  fieldIssues: FieldIssue[];
};

/**
 * İstek dışı bir nedenle gönderim yapılamadığında (ör. gerekli metin yüklenemedi) form düzeyinde gösterilecek
 * iletiyi taşır; `problemOutcome` bunu Go hatası gibi işler.
 */
export class FormMessageError extends Error {
  constructor(readonly messageKey: string) {
    super(messageKey);
    this.name = 'FormMessageError';
  }
}

/** `body.consents[0].text_sha256` → `consents`; `body` dışı konum (path, query, header) → undefined. */
export function fieldFromLocation(location: string | undefined): string | undefined {
  const match = /^body\.([A-Za-z0-9_]+)/.exec(location ?? '');
  return match?.[1];
}

export function problemOutcome(
  error: unknown,
  fields: readonly string[],
  has: HasKey,
): ProblemOutcome {
  if (error instanceof FormMessageError)
    return { formMessageKey: error.messageKey, fieldIssues: [] };
  const messageKey = problemMessageKey(error, has);
  const details = error instanceof ApiError ? (error.problem?.errors ?? []) : [];
  if (details.length === 0) return { formMessageKey: messageKey, fieldIssues: [] };

  // Modül kodu (`identity.weak_password`) alana özgüdür; platform kodu (`validation_failed`) değildir.
  const moduleCode = messageKey.slice('errors.'.length).includes('.');
  const fieldMessage = moduleCode ? messageKey : FORM_ERROR_KEYS.invalid;
  const fieldIssues: FieldIssue[] = [];
  let unmapped = false;
  for (const detail of details) {
    const field = fieldFromLocation(detail.location);
    if (!field || !fields.includes(field)) {
      unmapped = true;
      continue;
    }
    if (!fieldIssues.some((i) => i.field === field)) {
      fieldIssues.push({ field, messageKey: fieldMessage });
    }
  }
  return {
    formMessageKey: unmapped || fieldIssues.length === 0 ? messageKey : undefined,
    fieldIssues,
  };
}
