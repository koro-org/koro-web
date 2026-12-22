import 'server-only';

import { fetchMine, type OrvalResponse, type Success } from '@/features/me/server/fetch';
import {
  type getAdminQueuesResponse,
  getGetAdminQueuesUrl,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { QueueStats } from '@/lib/api/generated/model';
import { isMfaRequired } from '@/lib/api/http';
import { ApiError } from '@/lib/api/server';

import { NO_FILTERS, type StatsFilterKey, type StatsFilters } from '../filters';
import { hasRange, type StatsQuery, type StatsRange } from '../range';

/**
 * Panel istatistiği okuması (WEB-049; `get…Stats`, `adminGetProductMetrics`). Sayfanın ikincil okumasıdır: Go 403
 * (rol yok, MFA'sız oturum) ya da 404 (hassas kulüpte platform personeli, BE-163 k41) → `null`, bölüm gizlenir, sayfa
 * düşmez. Önbellek yok (`fetchMine` no-store). `hidden: []`: okuma sayfanın kendisidir, 403/404 sayfa kapısına
 * (`guardOrgPage`) düşer (kulüp Sonuçlar'ı, WEB-197).
 *
 * Go 422 verirse (WEB-085) `errors[].location` okunur: `query.from`/`query.to` ya da konumsuz ret (`kvkk.invalid_period`)
 * → aralık düşer, `invalid`; `query.<süzgeç>` → o süzgeç düşer ve `rejected`'a `invalid` olarak yazılır (alanında
 * gösterilir). Kalanla bir kez daha okunur. Düşecek bir şey yoksa hata fırlar.
 */
const HIDDEN = [403, 404] as const;
const RANGE_PARAMS = ['from', 'to'];

export type StatsRead<T> = {
  data: T;
  invalid: boolean;
  /** Uygulanmayan süzgeçler ve nedenleri (ön eleme + Go reddi). */
  rejected: StatsFilters['rejected'];
  /** Yanıtın gerçekten daralttığı süzgeçler. */
  applied: StatsFilters['query'];
};

type Query = StatsQuery & StatsFilters['query'];

function rejectedParams(error: ApiError): string[] {
  return (error.problem?.errors ?? [])
    .map((e) => e.location ?? '')
    .filter((location) => location.startsWith('query.'))
    .map((location) => location.slice('query.'.length));
}

export async function readStats<R extends OrvalResponse, P extends Query = Query>(
  url: (query: P) => string,
  range: StatsRange,
  filters: StatsFilters,
  hidden: readonly [],
): Promise<StatsRead<Success<R>>>;
export async function readStats<R extends OrvalResponse, P extends Query = Query>(
  url: (query: P) => string,
  range: StatsRange,
  filters?: StatsFilters,
): Promise<StatsRead<Success<R>> | null>;
export async function readStats<R extends OrvalResponse, P extends Query = Query>(
  url: (query: P) => string,
  range: StatsRange,
  filters: StatsFilters = NO_FILTERS,
  hidden: readonly number[] = HIDDEN,
): Promise<StatsRead<Success<R>> | null> {
  const read = async (query: Query) => fetchMine<R>(url(query as P), { missing: hidden });
  const result = (
    data: Success<R> | null,
    invalid: boolean,
    rejected: StatsFilters['rejected'],
    applied: StatsFilters['query'],
  ): StatsRead<Success<R>> | null => (data === null ? null : { data, invalid, rejected, applied });
  try {
    return result(
      await read({ ...range.query, ...filters.query }),
      range.invalid,
      filters.rejected,
      filters.query,
    );
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 422)) throw error;
    const params = rejectedParams(error);
    const filterKeys = Object.keys(filters.query) as StatsFilterKey[];
    const named = filterKeys.filter((key) => params.includes(key));
    const badRange =
      hasRange(range.query) && (params.some((p) => RANGE_PARAMS.includes(p)) || named.length === 0);
    // Konumsuz ret aralıksız okumada: süzgeçlerin hepsi düşer (Go her süzgeç retinde parametreyi adlandırır).
    const badFilters = named.length === 0 && !badRange ? filterKeys : named;
    if (!badRange && badFilters.length === 0) throw error;
    const rejected = { ...filters.rejected };
    const applied: StatsFilters['query'] = {};
    for (const key of filterKeys) {
      if (badFilters.includes(key)) rejected[key] = 'invalid';
      else applied[key] = filters.query[key];
    }
    const query: Query = { ...(badRange ? {} : range.query), ...applied };
    return result(await read(query), range.invalid || badRange, rejected, applied);
  }
}

/**
 * `readStats` gibi ikincil okuma, ama MFA eksikliğini düz 403'ten ayırır (WEB-207): `mfaRequired` ise sayfa bölümün
 * yerinde doğrulama uyarısını (`MfaRequiredCard`) gösterir, sayılar sessizce kaybolmaz.
 */
export async function readStatsOrMfa<R extends OrvalResponse, P extends Query = Query>(
  url: (query: P) => string,
  range: StatsRange,
  filters?: StatsFilters,
): Promise<{ stats: StatsRead<Success<R>> | null; mfaRequired: boolean }> {
  try {
    return {
      stats: await readStats<R, P>(url, range, filters ?? NO_FILTERS, []),
      mfaRequired: false,
    };
  } catch (error) {
    if (!(error instanceof ApiError && HIDDEN.some((status) => status === error.status))) {
      throw error;
    }
    return { stats: null, mfaRequired: isMfaRequired(error) };
  }
}

/**
 * Kuyruk kartının okuması (BE-196 `getAdminQueues`, WEB-086): sayfanın ikincil okuması, aralık ve süzgeç yok. Go
 * 403/404 ya da oran sınırı (429) → `null`, kart gizlenir, sayfa düşmez. MFA eksikse fırlar (`surfaceMfa`, WEB-209):
 * çağıran `settle` ile karşılar, genel bakış doğrulama uyarısını gösterir.
 */
export async function readQueues(): Promise<QueueStats | null> {
  return fetchMine<getAdminQueuesResponse>(getGetAdminQueuesUrl(), {
    missing: [...HIDDEN, 429],
    surfaceMfa: true,
  });
}
