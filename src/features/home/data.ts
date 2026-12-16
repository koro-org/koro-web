import 'server-only';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { addDays, datePresetRange, dayKey } from '@/components/koro/dates';
import { AGENDA_TIME_ZONE, agendaWindow } from '@/features/events/agenda';
import { loadEventAgenda } from '@/features/events/agenda-data';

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
  const window = agendaWindow(range, 1, dayKey(now, AGENDA_TIME_ZONE));
  const agenda = await loadEventAgenda({}, window, { probe: false });
  return agenda ? agenda.events.slice(0, limit) : null;
}

/** "Önümüzdeki hafta" (S1 `koro-satirlar`): bu haftanın Pazar'ından sonraki yedi gün, en yakın önce. */
export async function loadNextWeekEvents(
  now: number,
  limit: number,
): Promise<EtkinlikKartiVerisi[] | null> {
  const { to } = datePresetRange('bu-hafta', now, AGENDA_TIME_ZONE);
  const range = { from: addDays(to, 1), to: addDays(to, 7) };
  const window = agendaWindow(range, 1, dayKey(now, AGENDA_TIME_ZONE));
  const agenda = await loadEventAgenda({}, window, { probe: false });
  return agenda ? agenda.events.slice(0, limit) : null;
}

/**
 * Üniversite kartının "Sıradaki" satırı (S1 `koro-universite__sirada`, öneri): üniversitenin önümüzdeki 14 gündeki ilk
 * etkinliği (Koro ya da toplanan; `university_id` süzgeci). Okunamazsa ya da yoksa satır yok.
 */
export async function loadNextUniversityEvent(
  universityId: string,
  now: number,
): Promise<EtkinlikKartiVerisi | undefined> {
  const window = agendaWindow({}, 1, dayKey(now, AGENDA_TIME_ZONE));
  try {
    const agenda = await loadEventAgenda({ university_id: universityId }, window, {
      probe: false,
    });
    return agenda?.events[0];
  } catch {
    return undefined;
  }
}
