import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListEventRegistrationsUrl,
  type listEventRegistrationsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { ApiError } from '@/lib/api/server';

import { COUNT_LIMIT, type KeyRegistrationStatus, type RegistrationCount } from '../registrations';

export type RegistrationCounts = { all: RegistrationCount } & Record<
  KeyRegistrationStatus,
  RegistrationCount
>;

/**
 * Kayıt süzgeci sayıları (WEB-177, `kulup-katilim`): "Tümü", "Onay bekliyor", "Bekleme listesi". Sözleşmede sayım ucu
 * yok; her sayı listenin kendisiyle (`listEventRegistrations`, aynı süzgeç, `COUNT_LIMIT`'lik tek sayfa) okunur, böylece
 * süzülmüş sonuçla eşleşir. Satırlar sunucuda kalır, istemciye yalnız sayı gider. Go her listeyi denetim kaydına yazar
 * (sayım da bir okumadır). Okunamayan sayı `null` → etiket sayısız; sayfa düşmez (ana liste ayrıca okunur).
 */
export async function loadRegistrationCounts(eventId: string): Promise<RegistrationCounts> {
  const [all, pending, waitlisted] = await Promise.all([
    countRegistrations(eventId),
    countRegistrations(eventId, 'pending'),
    countRegistrations(eventId, 'waitlisted'),
  ]);
  return { all, pending, waitlisted };
}

async function countRegistrations(
  eventId: string,
  status?: KeyRegistrationStatus,
): Promise<RegistrationCount> {
  try {
    const page = await fetchMine<listEventRegistrationsResponse>(
      getListEventRegistrationsUrl(eventId, {
        limit: COUNT_LIMIT,
        ...(status ? { status: [status] } : {}),
      }),
    );
    return { count: page.items.length, more: Boolean(page.next_cursor) };
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
