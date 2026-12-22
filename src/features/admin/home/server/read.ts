import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminGetIngestSummaryResponse,
  getAdminGetIngestSummaryUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { IngestSummaryDTO } from '@/lib/api/generated/model';
import { isMfaRequired } from '@/lib/api/http';
import { ApiError } from '@/lib/api/server';

import { requestIdOf } from '../home';

/**
 * Genel bakışın okumaları (WEB-102). Her bölüm ikincil okumadır: Go 403/404 (rol yok) ya da 429 → `null`, bölüm
 * gizlenir. MFA'sız oturumu kuyruk okuması bildirir (`mfaRequired`): her platform rolü onu okur, sayfa tek uyarı çizer. Başka Go hatası sayfayı düşürmez, bölüm yerinde "Yüklenemedi." der (07 §4.10): `Settled`.
 * 401 yönlendirmesi ve Go dışı hatalar yine fırlar.
 */
export const HIDDEN = [403, 404, 429] as const;

export type Settled<T> =
  { ok: true; value: T } | { ok: false; requestId?: string; mfaRequired?: boolean };

export async function settle<T>(read: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await read };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return {
      ok: false,
      requestId: requestIdOf(error.problem?.instance),
      mfaRequired: isMfaRequired(error),
    };
  }
}

/**
 * Toplama özeti (BE-231 `adminGetIngestSummary`, `ingest.source.list`: platform yöneticisi): kaynakların sağlığı, onay
 * bekleyen toplanan etkinlik sayısı, ay içi harcama ve tavan. Panoda uyarılara (`homeAlerts`) ve bekleyen işlerin
 * "Onay kuyruğu" kutusuna girer; 403/404/429 → `null`, ikisi de görünmez.
 */
export async function readIngestSummary(): Promise<IngestSummaryDTO | null> {
  return fetchMine<adminGetIngestSummaryResponse>(getAdminGetIngestSummaryUrl(), {
    missing: HIDDEN,
  });
}
