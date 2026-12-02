import 'server-only';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { datePresetRange, dayKey } from '@/components/koro/dates';
import { AGENDA_TIME_ZONE, agendaWindow } from '@/features/events/agenda';
import { loadEventAgenda } from '@/features/events/agenda-data';

/**
 * "Bu hafta" şeridi: etkinlik keşfiyle aynı birleşik okuma (Koro + toplanan, `loadEventAgenda`), aralık "Bu hafta" çipi
 * (bugün → Pazar, Türkiye saati). Gösterilen kart sayısı `limit`; devam yoklaması yok ("Tümünü gör" bağlantısı var).
 * Koro listesi okunamazsa (`null`) bölüm düşer.
 */
export async function loadWeekEvents(now: number, limit: number): Promise<EtkinlikKartiVerisi[]> {
  const range = datePresetRange('bu-hafta', now, AGENDA_TIME_ZONE);
  const window = agendaWindow(range, 1, dayKey(now, AGENDA_TIME_ZONE));
  const agenda = await loadEventAgenda({}, window, { probe: false });
  return agenda?.events.slice(0, limit) ?? [];
}
