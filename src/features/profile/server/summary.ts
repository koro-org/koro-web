import 'server-only';

import { unstable_rethrow } from 'next/navigation';

import { fetchMine, type Success } from '@/features/me/server/fetch';
import {
  getListMyRegistrationsUrl,
  type listMyRegistrationsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import {
  getListMyContactRequestsUrl,
  type listMyContactRequestsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import {
  getGetMyPrivacyUrl,
  type getMyPrivacyResponse,
} from '@/lib/api/generated/endpoints/students/students';
import type { ListMyRegistrationsStatusItem } from '@/lib/api/generated/model';

import { STUDENT_ABSENT } from './load';

/** Panel özeti kartı başına satır: özet, ayrıntı ilgili sayfada. */
export const SUMMARY_SIZE = 3;

/** Yaklaşan sayılan kayıt: geçerli ya da karar bekleyen; iptal/ret/süresi dolmuş kayıt özete girmez. */
export const ACTIVE_REGISTRATION_STATUSES = [
  'pending',
  'confirmed',
  'waitlisted',
  'checked_in',
] as const satisfies readonly ListMyRegistrationsStatusItem[];

export type SummarySection<T> = { failed: true } | { failed: false; data: T };

/**
 * Kartın okuması: Go hatası ya da Go'ya ulaşamama yalnız o kartı düşürür, panel açık kalır. Next'in iç sinyalleri
 * (`fetchMine`'ın 401 → giriş yönlendirmesi dahil) yeniden fırlar.
 */
async function section<T>(load: () => Promise<T>): Promise<SummarySection<T>> {
  try {
    return { failed: false, data: await load() };
  } catch (error) {
    unstable_rethrow(error);
    return { failed: true };
  }
}

/** En yakın başlangıç önce (Go'nun tek sırası); bitmiş etkinlik gelmez. */
export function loadUpcomingRegistrations(): Promise<
  SummarySection<Success<listMyRegistrationsResponse>>
> {
  return section(() =>
    fetchMine<listMyRegistrationsResponse>(
      getListMyRegistrationsUrl({
        limit: SUMMARY_SIZE,
        upcoming: true,
        status: [...ACTIVE_REGISTRATION_STATUSES],
      }),
    ),
  );
}

/** Yanıt bekleyen talepler, en yeni önce; süresi geçen talebi Go `pending` saymaz. */
export function loadPendingContactRequests(): Promise<
  SummarySection<Success<listMyContactRequestsResponse>>
> {
  return section(() =>
    fetchMine<listMyContactRequestsResponse>(
      getListMyContactRequestsUrl({ status: 'pending', limit: SUMMARY_SIZE }),
    ),
  );
}

/** `data: null` = öğrenci doğrulaması yok (Go `students.verification_required`); hata değil, kart yönlendirir. */
export function loadPrivacySummary(): Promise<
  SummarySection<Success<getMyPrivacyResponse> | null>
> {
  return section(() =>
    fetchMine<getMyPrivacyResponse>(getGetMyPrivacyUrl(), { missing: STUDENT_ABSENT }),
  );
}
