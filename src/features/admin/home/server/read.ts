import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminQueryAuditEventsResponse,
  getAdminQueryAuditEventsUrl,
} from '@/lib/api/generated/endpoints/audit/audit';
import type { AuditEventDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

import { type HomeAlert, recentRows, recentSearch, requestIdOf } from '../home';

/**
 * Genel bakışın okumaları (WEB-102). Her bölüm ikincil okumadır: Go 403/404 (rol yok, MFA'sız oturum) ya da 429 →
 * `null`, bölüm gizlenir. Başka Go hatası sayfayı düşürmez, bölüm yerinde "Yüklenemedi." der (07 §4.10): `Settled`.
 * 401 yönlendirmesi ve Go dışı hatalar yine fırlar.
 */
export const HIDDEN = [403, 404, 429] as const;

export type Settled<T> = { ok: true; value: T } | { ok: false; requestId?: string };

export async function settle<T>(read: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await read };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { ok: false, requestId: requestIdOf(error.problem?.instance) };
  }
}

/**
 * Son işlemler (BE-128 `adminQueryAuditEvents`, POST gövdesi; `audit.event.list`: DPO + platform yöneticisi). Ölçüt
 * kişisel değil (yalnız tarih aralığı ve sayfa boyu), yine de gövdede. Go bu aramayı da denetim kaydına yazar; panonun
 * kendi aramaları `recentRows`'ta ayıklanır.
 */
export async function readRecent(today: string): Promise<AuditEventDTO[] | null> {
  const list = await fetchMine<adminQueryAuditEventsResponse>(getAdminQueryAuditEventsUrl(), {
    search: recentSearch(today),
    missing: HIDDEN,
  });
  return list ? recentRows(list.items) : null;
}

/**
 * Uyarılar: toplama kaynaklarının durumu ve harcaması BE-231 `GET /admin/ingest/summary`'den gelecek; uç henüz
 * sözleşmede yok, bölüm görünmez. Uç gelince burada okunur ve `HomeAlert`'e çevrilir (eşikler Go'nun alanlarından).
 */
export async function readHomeAlerts(): Promise<HomeAlert[]> {
  return [];
}
