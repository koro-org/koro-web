import 'server-only';

import { fetchMine, type OrvalResponse, type Success } from '@/features/me/server/fetch';
import { ApiError } from '@/lib/api/server';

import { hasRange, type StatsQuery, type StatsRange } from '../range';

/**
 * Panel istatistiği okuması (WEB-049; `get…Stats`, `adminGetProductMetrics`). Sayfanın ikincil okumasıdır: Go 403
 * (rol yok, MFA'sız oturum) ya da 404 (hassas kulüpte platform personeli, BE-163 k41) → `null`, bölüm gizlenir, sayfa
 * düşmez. Go aralığı reddederse (422 `validation_failed`/`kvkk.invalid_period`) varsayılan aralıkla bir kez daha okunur
 * ve `invalid` işaretlenir. Önbellek yok (`fetchMine` no-store).
 */
const HIDDEN = [403, 404] as const;

export type StatsRead<T> = { data: T; invalid: boolean };

export async function readStats<R extends OrvalResponse>(
  url: (query: StatsQuery) => string,
  range: StatsRange,
): Promise<StatsRead<Success<R>> | null> {
  try {
    const data = await fetchMine<R>(url(range.query), { missing: HIDDEN });
    return data === null ? null : { data, invalid: range.invalid };
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 422 && hasRange(range.query))) throw error;
    const data = await fetchMine<R>(url({}), { missing: HIDDEN });
    return data === null ? null : { data, invalid: true };
  }
}
