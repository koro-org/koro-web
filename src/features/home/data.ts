import 'server-only';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { addDays, datePresetRange } from '@/components/koro/dates';
import { AGENDA_TIME_ZONE, agendaWindow } from '@/features/events/agenda';
import { loadEventAgenda } from '@/features/events/agenda-data';
import { loadCampusProgram } from '@/features/universities/data';

/**
 * "Bu hafta" (S1 `koro-hafta`): etkinlik keşfiyle aynı birleşik okuma (Koro + toplanan, `loadEventAgenda`), aralık
 * "Bu hafta" çipi (bugün → Pazar, Türkiye saati). Gösterilen kart sayısı `limit`; devam yoklaması yok ("Tümünü gör"
 * bağlantısı var). Koro listesi okunamazsa (`null`) bölüm hata kutusuna düşer (Go hatası fırlar).
 */
export async function loadWeekEvents(
  now: number,
  limit: number,
): Promise<EtkinlikKartiVerisi[] | null> {
  const range = datePresetRange('bu-hafta', now, AGENDA_TIME_ZONE);
  const window = agendaWindow(range, 1, now);
  const agenda = await loadEventAgenda({}, window, { probe: false, limit });
  return agenda?.events ?? null;
}

export function nextWeekRange(now: number) {
  const { to } = datePresetRange('bu-hafta', now, AGENDA_TIME_ZONE);
  return { from: addDays(to, 1), to: addDays(to, 7) };
}

/** "Önümüzdeki hafta" (S1 `koro-satirlar`): bu haftanın Pazar'ından sonraki yedi gün, en yakın önce. */
export async function loadNextWeekEvents(
  now: number,
  limit: number,
): Promise<EtkinlikKartiVerisi[] | null> {
  const window = agendaWindow(nextWeekRange(now), 1, now);
  const agenda = await loadEventAgenda({}, window, { probe: false, limit });
  return agenda?.events ?? null;
}

/**
 * Üniversite kartında kampüs listesinin ilk etkinliği. Okunamazsa ya da yoksa satır yok.
 */
export async function loadNextUniversityEvent(
  universityId: string,
  now: number,
): Promise<EtkinlikKartiVerisi | undefined> {
  const program = await loadCampusProgram(universityId, now, true);
  return program.cards[0];
}
