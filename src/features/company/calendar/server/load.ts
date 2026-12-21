import 'server-only';

import type { TrackingSummary } from '@/features/company/pipeline/tracking';
import { loadClubOrgIds } from '@/features/clubs/data';
import { fetchMine } from '@/features/me/server/fetch';
import {
  getListCompanyCalendarUrl,
  type listCompanyCalendarResponse,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';

import { type CalendarEvent, type CalendarFilters, toCalendarEvent } from '../model';

export type CalendarData = {
  events: CalendarEvent[];
  /** Etkinlik kimliği → takip özeti (yalnız takiptekiler). */
  tracking: Record<string, TrackingSummary>;
  truncated: boolean;
};

/**
 * Pencerenin etkinlikleri tek istekte (WEB-188; BE-287 `listCompanyCalendar`, `from`/`to` Türkiye günleri, iki uç
 * dahil, en çok 62 gün): takip işareti, yöneticide sponsor ve paket işaretleri aynı yanıtta. Go 500 etkinlikte keser
 * (`truncated`: "üniversite ya da kategoriyle daraltın"); imleç yok. Oturumlu, önbelleksiz okuma (`fetchMine`): panel
 * kodunda "use cache" yok. Kulüp süzgeci adı `listClubs` ile org kimliklerine çevrilir (`host_org_id`, public liste
 * kalıbı); eşleşen kulüp yoksa liste boş. Go 4xx'i (ör. geçersiz süzgeç) sayfa hata sınırına gider.
 */
export async function loadCalendar(
  orgId: string,
  filters: CalendarFilters,
  window: { from: string; to: string },
): Promise<CalendarData> {
  const { club, university_id, tracked, stage, ...rest } = filters;
  const hostIds = club ? await loadClubOrgIds(club) : undefined;
  if (hostIds?.length === 0) return { events: [], tracking: {}, truncated: false };
  const page = await fetchMine<listCompanyCalendarResponse>(
    getListCompanyCalendarUrl(orgId, {
      ...rest,
      ...(university_id ? { university_id: [university_id] } : {}),
      ...(hostIds ? { host_org_id: hostIds } : {}),
      ...(tracked ? { tracked: true } : {}),
      ...(stage ? { stage: [stage] } : {}),
      from: window.from,
      to: window.to,
    }),
  );
  const events: CalendarEvent[] = [];
  const tracking: Record<string, TrackingSummary> = {};
  for (const entry of page.items) {
    const { event, tracking: summary } = toCalendarEvent(entry);
    events.push(event);
    if (summary) tracking[event.id] = summary;
  }
  return { events, tracking, truncated: page.truncated };
}
