import 'server-only';

import { cache } from 'react';

import { type CtaNote, registrationCta } from '@/features/events/detail';
import { toSignedInEventView } from '@/features/events/view';
import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import type { MyRegistrationDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';

export type ViewerRegistration =
  | { signedIn: false }
  | {
      signedIn: true;
      registration?: MyRegistrationDTO;
      closed?: CtaNote;
      form?: { waitlist: boolean; approval: boolean };
    };

/**
 * Public sayfada okurun kaydı ve varsa kaydın kapanma nedeni: `getEvent` oturumla ve önbelleksiz. Hesap açılırken
 * kayıt süresi veya kontenjan bitebilir. Sayfa gövdesi önbellekten gelse de formun yerinde güncel gerekçe gösterilir.
 * Oturum geçersizse (401) okur anonim sayılır. Etkinlik artık görünmüyorsa (404/410) form açılmaz.
 * Geçici bir hata kayıt eylemini düşürmez (kayıt yok sayılır, Go ikinci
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
    if (event.my_registration) return { signedIn: true, registration: event.my_registration };
    const view = toSignedInEventView(event);
    if (!view) return { signedIn: true, closed: { key: 'eventUnavailable' } };
    const cta = registrationCta(view);
    if (cta.kind !== 'register') return { signedIn: true, closed: cta.note };
    const now = Date.now();
    if (Date.parse(view.endsAt) <= now) return { signedIn: true, closed: { key: 'ended' } };
    if (view.registrationClosesAt && Date.parse(view.registrationClosesAt) <= now) {
      return { signedIn: true, closed: { key: 'registrationClosed' } };
    }
    if (view.registrationOpensAt && Date.parse(view.registrationOpensAt) > now) {
      return { signedIn: true, closed: { key: 'registrationNotOpen' } };
    }
    return {
      signedIn: true,
      form: { waitlist: cta.waitlist, approval: view.registrationMode === 'manual' },
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { signedIn: false };
    if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
      return { signedIn: true, closed: { key: 'eventUnavailable' } };
    }
    return { signedIn: true };
  }
});
