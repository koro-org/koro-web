import type { EventFilters } from '@/features/events/filters';

import type { ImportedEventQuery } from './data';

/** Gün (YYYY-MM-DD) sınırları Türkiye saatinde (toplanan etkinliklerin saat dilimi, sabit +03:00). */
const TR_OFFSET = '+03:00';

function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/**
 * Etkinlik keşfindeki süzgeç → `listImportedEvents` sorgusu (WEB-092). Toplanan etkinlik yalnız üniversite ve tarih
 * aralığıyla süzülebilir; arama, kategori, biçim, şehir ya da kulüp adı süzgeci varken bölüm gösterilmez (`null`:
 * süzgeçle uyuşmayan kart çıkmasın). Bitiş günü dahil (`to` = ertesi günün başı, Go "starts before").
 */
export function importedQueryOf(filters: EventFilters): ImportedEventQuery | null {
  const { university_id, starts_from, starts_to, ...rest } = filters;
  if (Object.values(rest).some((v) => v !== undefined)) return null;
  return {
    ...(university_id ? { university_id } : {}),
    ...(starts_from ? { from: `${starts_from}T00:00:00${TR_OFFSET}` } : {}),
    ...(starts_to ? { to: `${nextDay(starts_to)}T00:00:00${TR_OFFSET}` } : {}),
  };
}
