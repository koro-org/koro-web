import 'server-only';

import { cacheLife } from 'next/cache';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { datePresetRange } from '@/components/koro/dates';
import { AGENDA_TIME_ZONE, agendaWindow } from '@/features/events/agenda';
import { loadEventAgenda } from '@/features/events/agenda-data';
import { fetchPublic } from '@/features/public/fetch';
import { getGetPublicSummaryUrl } from '@/lib/api/generated/endpoints/stats/stats';
import type { PublicSummary } from '@/lib/api/generated/model';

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

export type HomeSummary = { events: number; clubs: number; universities: number };

/**
 * Vitrin sayacı (koro-design v1.2 `koro-vitrin__sayac`; `getPublicSummary`, BE-232): yaklaşan etkinlik (Koro +
 * toplanan), kulüp ve etkin üniversite sayısı. Herkese aynı kamu verisi: cookie'siz, önbellekli; Go yanıtı 300 sn
 * önbelleğe izin verir, ömür dakikalar. Okunamazsa çağıran sayacı çizmez.
 */
export async function loadHomeSummary(): Promise<HomeSummary | null> {
  'use cache';
  cacheLife('minutes');
  const summary = await fetchPublic<PublicSummary>(getGetPublicSummaryUrl());
  if (!summary) return null;
  return {
    events: summary.upcoming_events,
    clubs: summary.clubs,
    universities: summary.universities,
  };
}
