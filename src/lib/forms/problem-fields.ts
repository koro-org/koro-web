import { ApiError, retryAfterSeconds } from '@/lib/api/http';
import {
  codeMessageKey,
  type HasKey,
  type ProblemAudience,
  problemMessageKey,
} from '@/lib/api/problems';

import { FORM_ERROR_KEYS } from './zod-messages';

/**
 * Go'nun RFC 9457 yanıtını forma dağıtır (saf fonksiyon; birim testli):
 * - `errors[].location` `body.<alan>` biçimindedir (`body.consents[0].text_sha256` → `consents`,
 *   `body.answers.tshirt` → `answers.tshirt`); formda o ad varsa hata o alana yazılır,
 * - alana bağlanamayan her şey (alan hatası olmayan sorun, bilinmeyen konum) form düzeyindeki iletiye düşer.
 *
 * İletiler çeviri anahtarıdır. Alanın iletisi, girdinin kendi kodu (`errors[i].code`, BE-140; ör. çok kalemli sepette
 * her kalemin ret nedeni) yoksa problemin kodu üzerinden, o kodun kendi çevirisi varsa odur (ör.
 * `errors.identity.weak_password`, okura göre `buyerErrors.…`); genel doğrulama hatasında `forms.errors.invalid`. Go'nun `errors[].message`
 * metni (İngilizce, teknik) gösterilmez ve istemci yanıta ek ipucu (ör. "bu e-posta kayıtlı") eklemez.
 */
export type FieldIssue = { field: string; messageKey: string };

export type ProblemOutcome = {
  /** Form düzeyinde gösterilecek ileti; tüm hatalar alanlara dağıldıysa yok. */
  formMessageKey?: string;
  fieldIssues: FieldIssue[];
  /** 429'un `Retry-After`'ı (saniye, WEB-067): form o kadar yeniden gönderilmez, kalan süre gösterilir. */
  retryAfter?: number;
};

/**
 * İstek dışı bir nedenle gönderim yapılamadığında (ör. gerekli metin yüklenemedi) form düzeyinde gösterilecek
 * iletiyi taşır; `problemOutcome` bunu Go hatası gibi işler.
 */
export class FormMessageError extends Error {
  readonly retryAfter?: number;

  constructor(
    readonly messageKey: string,
    { retryAfter }: { retryAfter?: number } = {},
  ) {
    super(messageKey);
    this.retryAfter = retryAfter;
    this.name = 'FormMessageError';
  }
}

/**
 * Bir ucun 429'unu o uca özgü metinle söyler (WEB-146; BE-263/BE-264): Go'nun 429 kodu tek (`rate_limited`), neyin
 * sayıldığı (e-posta adresi, hesap) uca göre değişir ve sözleşmede yazılıdır. Bekleme süresi yine Go'nun
 * `Retry-After`'ından (`ApiForm` ve `useApiAction` düğmeyi o kadar kilitler); öteki hatalar olduğu gibi geçer.
 */
export async function withRateLimitMessage<T>(messageKey: string, request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      throw new FormMessageError(messageKey, { retryAfter: retryAfterSeconds(error) });
    }
    throw error;
  }
}

/**
 * Go konumunu formdaki alana bağlar: `body.` sonrası yol, en uzun eşleşen alan adı (nokta/dizin sınırında).
 * `body.consents[0].text_sha256` → `consents`; iç içe alanlarda `body.answers.tshirt` → `answers.tshirt` (dinamik
 * etkinlik formu, WEB-005). `body` dışı konum (path, query, header) ya da formda olmayan alan → undefined.
 */
export function fieldForLocation(
  location: string | undefined,
  fields: readonly string[],
): string | undefined {
  const rest = /^body\.(.+)$/.exec(location ?? '')?.[1];
  if (!rest) return undefined;
  const path = rest.replace(/\[(\d+)\]/g, '.$1');
  let best: string | undefined;
  for (const field of fields) {
    const hit = path === field || path.startsWith(`${field}.`);
    if (hit && (!best || field.length > best.length)) best = field;
  }
  return best;
}

/**
 * Modül kodu (`identity.weak_password`) alana özgüdür; platform kodu (`validation_failed`) değildir.
 * Ad alanı.modül.kod (`errors.identity.weak_password`, `buyerErrors.catalog.sold_out`) ↔ `errors.validation_failed`.
 */
function fieldMessageKey(key: string): string {
  return key.split('.').length > 2 ? key : FORM_ERROR_KEYS.invalid;
}

export function problemOutcome(
  error: unknown,
  fields: readonly string[],
  has: HasKey,
  audience?: ProblemAudience,
): ProblemOutcome {
  if (error instanceof FormMessageError)
    return { formMessageKey: error.messageKey, fieldIssues: [], retryAfter: error.retryAfter };
  const retryAfter = retryAfterSeconds(error);
  const messageKey = problemMessageKey(error, has, audience);
  const details = error instanceof ApiError ? (error.problem?.errors ?? []) : [];
  if (details.length === 0) return { formMessageKey: messageKey, fieldIssues: [], retryAfter };

  const fieldIssues: FieldIssue[] = [];
  let unmapped = false;
  for (const detail of details) {
    const field = fieldForLocation(detail.location, fields);
    if (!field) {
      unmapped = true;
      continue;
    }
    if (!fieldIssues.some((i) => i.field === field)) {
      const key = codeMessageKey(detail.code, has, audience) ?? messageKey;
      fieldIssues.push({ field, messageKey: fieldMessageKey(key) });
    }
  }
  return {
    formMessageKey: unmapped || fieldIssues.length === 0 ? messageKey : undefined,
    fieldIssues,
    retryAfter,
  };
}
