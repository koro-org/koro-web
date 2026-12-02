import 'server-only';

import { cache } from 'react';

import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import type { MyRegistrationDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';

export type ViewerRegistration =
  { signedIn: false } | { signedIn: true; registration?: MyRegistrationDTO };

/**
 * Public etkinlik sayfasındaki oturumlu okurun kaydı: `getEvent` **oturumla ve önbelleksiz** (`serverFetch`,
 * `no-store`); yalnız `my_registration` alınır, gerisi atılır (sayfa gövdesi önbellekli anonim okumadan gelir).
 * Oturum geçersizse (401) okur anonim sayılır; başka hata kayıt eylemini düşürmez (kayıt yok sayılır, Go ikinci
 * kaydı `events.already_registered` ile zaten reddeder). İstek başına bir okuma (React `cache`): detay şablonu kayıt
 * eylemini kart ve mobil çubuk için iki kez çizer (WEB-099).
 */
export const loadViewerRegistration = cache(async function loadViewerRegistration(
  eventId: string,
): Promise<ViewerRegistration> {
  try {
    const event = okData(
      await serverFetch<getEventResponse>(getGetEventUrl(encodeURIComponent(eventId))),
    );
    return { signedIn: true, registration: event.my_registration };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { signedIn: false };
    return { signedIn: true };
  }
});
