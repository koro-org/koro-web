import 'server-only';

import { cache } from 'react';

import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import type { EventDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';

import { onlineUrlOf, type ViewerRegistration, viewerFromEvent } from '../viewer-state';

export type { ViewerRegistration } from '../viewer-state';

type ViewerEvent =
  { ok: true; event: EventDTO } | { ok: false; reason: 'signedOut' | 'unavailable' | 'unknown' };

/**
 * Public sayfada okurun gözünden etkinlik: `getEvent` oturumla ve önbelleksiz, istek başına bir kez (React `cache`;
 * detay şablonu kayıt eylemini kart ve mobil çubuk için iki kez, çevrim içi satırını bir kez çizer). 401 → anonim,
 * 404/410 → artık görünmüyor, başka hata → bilinmiyor.
 */
const loadViewerEvent = cache(async function loadViewerEvent(
  eventId: string,
): Promise<ViewerEvent> {
  try {
    const event = okData(
      await serverFetch<getEventResponse>(getGetEventUrl(encodeURIComponent(eventId))),
    );
    return { ok: true, event };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      return { ok: false, reason: 'signedOut' };
    if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
      return { ok: false, reason: 'unavailable' };
    }
    return { ok: false, reason: 'unknown' };
  }
});

/**
 * Public sayfada okurun kaydı ve varsa kaydın kapanma nedeni (`viewerFromEvent`). Hesap açılırken kayıt süresi veya
 * kontenjan bitebilir: sayfa gövdesi önbellekten gelse de formun yerinde güncel gerekçe gösterilir. Kayıt durumu
 * okunamazsa (geçici hata) form açılmaz, "Kaydını kontrol edemedik" gösterilir (WEB-175 K05; eskiden kayıt yok
 * sayılıyordu ve kaydı olan öğrenciye yeniden form çıkıyordu).
 */
export async function loadViewerRegistration(eventId: string): Promise<ViewerRegistration> {
  const result = await loadViewerEvent(eventId);
  if (result.ok) return viewerFromEvent(result.event, Date.now());
  switch (result.reason) {
    case 'signedOut':
      return { signedIn: false };
    case 'unavailable':
      return { signedIn: true, closed: { key: 'eventUnavailable' } };
    default:
      return { signedIn: true, unknown: true };
  }
}

/** Onaylı katılımcının toplantı adresi (K01); yoksa ya da okunamazsa `undefined`. Genel sayfanın önbelleğine girmez. */
export async function loadViewerOnlineUrl(eventId: string): Promise<string | undefined> {
  const result = await loadViewerEvent(eventId);
  return result.ok ? onlineUrlOf(result.event) : undefined;
}
