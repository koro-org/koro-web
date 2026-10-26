import { z } from 'zod';

import { DEFAULT_EVENT_TIMEZONE, zonedTime } from '@/features/events-manage/event-form-model';

/**
 * KVKK formlarının ortak alan dönüşümleri (WEB-018; saf, birim testli). Veri kategorileri (ihlal, alt işleyen) Go'da
 * `snake_case` belirteç dizisidir (`identity`, `contact`, `health` …): formda virgülle ayrılmış tek metin alanı olarak
 * girilir, boşluklar kırpılır, boşlar atılır, tekrarlar teklenir. Kural (biçim, en çok/en az) sözleşme şemasından
 * (`contract`), Go yine denetler.
 */
export function splitTokens(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

export function joinTokens(tokens: readonly string[] | undefined): string {
  return (tokens ?? []).join(', ');
}

export function tokenListField<T extends z.ZodType<string[], string[]>>(contract: T) {
  return z.string().transform(splitTokens).pipe(contract);
}

/**
 * Türkiye saatiyle girilen an (`datetime-local`) → ISO. KVKK kayıtlarının zamanları (kimlik doğrulama, ihlal tespiti,
 * bildirimler) platform saatindedir (`DEFAULT_EVENT_TIMEZONE`, Europe/Istanbul); dönüşüm `zonedTime`'ındır. Zorunlu
 * sürümün çıktısı her zaman metindir (birleşim tipi burada daraltılır).
 */
export const KVKK_TIME_ZONE = DEFAULT_EVENT_TIMEZONE;

export function instantField(required: true): z.ZodType<string, string>;
export function instantField(required: false): z.ZodType<string | undefined, unknown>;
export function instantField(required: boolean): z.ZodType<string | undefined, unknown> {
  return zonedTime(KVKK_TIME_ZONE, required) as z.ZodType<string | undefined, unknown>;
}
