/**
 * KVKK/DPO listelerinin adres süzgeçleri (WEB-018). Değerler yalnız Go enum'u ya da kişisel olmayan kod (politika
 * kodu, gün); kişi bilgisi ve imleç adrese girmez. Ortak süzgeç yardımcıları `features/org/list.ts`'te (`enumParam`),
 * yönetim parametreleri `features/admin/list.ts`'te.
 */
export const AUDIENCE_PARAM = 'kitle';
export const LOCALE_PARAM = 'dil';
export const POLICY_PARAM = 'politika';
/** Alt işleyen durumu: `etkin` / `emekli` → Go `active=true|false`. */
export const ACTIVE_PARAM = 'durum';
export const ACTIVE_VALUES = { etkin: 'true', emekli: 'false' } as const;
export type ActiveValue = keyof typeof ACTIVE_VALUES;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function oneDay(search: Record<string, string | string[] | undefined>, name: string) {
  const raw = search[name];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (!value || !DAY.test(value)) return undefined;
  const ms = Date.parse(`${value}T00:00:00Z`);
  // Gerçek takvim günü mü (ör. 2026-02-31 değil).
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value ? value : undefined;
}

/** `YYYY-MM-DD` gününün ertesi günü (takvim; UTC aritmetiği, saat dilimsiz). */
function nextDay(day: string): string {
  const ms = Date.parse(`${day}T00:00:00Z`) + 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Tarih aralığı süzgeci (imha kaydı): günler Türkiye günüdür, bitiş günü dahil. Go'ya anlık olarak gider: başlangıç
 * günün başı, bitiş ertesi günün başı (`to` hariç). Biçim dışı gün yok sayılır. `toInstant` saat dilimi dönüşümüdür
 * (`fromZonedInput`); çağıran verir, modül saf kalır.
 */
export function dayRange(
  search: Record<string, string | string[] | undefined>,
  fromName: string,
  toName: string,
  toInstant: (local: string) => string | undefined,
): { fromDay?: string; toDay?: string; from?: string; to?: string } {
  const fromDay = oneDay(search, fromName);
  const toDay = oneDay(search, toName);
  const from = fromDay ? toInstant(`${fromDay}T00:00`) : undefined;
  const to = toDay ? toInstant(`${nextDay(toDay)}T00:00`) : undefined;
  return {
    ...(fromDay && from ? { fromDay, from } : {}),
    ...(toDay && to ? { toDay, to } : {}),
  };
}
