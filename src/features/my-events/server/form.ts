import 'server-only';

import {
  type getEventFormResponse,
  getGetEventFormUrl,
} from '@/lib/api/generated/endpoints/events/events';
import type { EventFormDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { serverFetch } from '@/lib/api/server';

/**
 * Kayıt sayfasında yanıt etiketleri için etkinliğin güncel formu (oturumla, önbelleksiz). Yalnız gösterim içindir:
 * okunamazsa (form kaldırıldı, etkinlik artık görünmüyor, Go'ya ulaşılamadı) yanıtlar anahtarlarıyla gösterilir.
 */
export async function loadFormForLabels(eventId: string): Promise<EventFormDTO | null> {
  try {
    return okData(
      await serverFetch<getEventFormResponse>(getGetEventFormUrl(encodeURIComponent(eventId))),
    );
  } catch {
    return null;
  }
}
