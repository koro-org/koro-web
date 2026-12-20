import 'server-only';

import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import type { EventDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { serverFetch } from '@/lib/api/server';

/**
 * Bilet sayfası için etkinliğin oturumlu okuması (önbelleksiz; WEB-175). Kaydın etkinlik özeti (`RegistrationEventDTO`)
 * adres, şehir, biçim, toplantı adresi ve son iptal anını taşımaz: harita hedefi (K08), "Çevrim içi katıl" (K01; Go
 * adresi yalnız onaylı katılımcıya verir) ve iptal penceresi (K06) buradan. Yalnız gösterim içindir: okunamazsa `null`,
 * bilet yine çizilir (salon adı kesin konum gibi sunulmaz, etkinliğe dönüş bağlantısı kalır).
 */
export async function loadEventForTicket(eventId: string): Promise<EventDTO | null> {
  try {
    return okData(await serverFetch<getEventResponse>(getGetEventUrl(encodeURIComponent(eventId))));
  } catch {
    return null;
  }
}
