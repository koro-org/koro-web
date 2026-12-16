import { dayNumber, dayString, FROM_PARAM, TO_PARAM } from '@/features/audit/filters';
import type { SearchParams } from '@/features/org/list';

/**
 * Panel istatistiklerinin tarih aralığı (WEB-049; saf, birim testli). Go'nun dört `get…Stats` ucu (BE-163) ve
 * `adminGetProductMetrics` (BE-164) aynı sorguyu alır: `from`/`to` = Europe/Istanbul günü (`YYYY-MM-DD`), iki uç dahil,
 * en çok 366 gün. Varsayılanı Go seçer (admin/şirket son 30 gün, kulüp/üniversite son 12 takvim ayı); gösterilen aralık
 * her zaman yanıtın `range`'idir, istemci tarih hesaplamaz.
 *
 * Adresteki süzgeç (`baslangic`, `bitis`; denetim kaydıyla aynı adlar) kişisel değildir. Go'ya gitmeden önce yalnız
 * 422'ye düşecek biçimler elenir: takvim dışı gün, başlangıç > bitiş, 366 günden uzun aralık, bugünden sonraki bitiş
 * (`kvkk.invalid_period`). Elenirse sorgu boş gider (Go varsayılanı) ve `invalid` işaretlenir.
 */
export const STATS_MAX_DAYS = 366;

export type StatsQuery = { from?: string; to?: string };
export type StatsRange = { query: StatsQuery; invalid: boolean };

function one(search: SearchParams, name: string): string | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value?.trim() || undefined;
}

export function statsRange(search: SearchParams, today: string): StatsRange {
  const rawFrom = one(search, FROM_PARAM);
  const rawTo = one(search, TO_PARAM);
  if (!rawFrom && !rawTo) return { query: {}, invalid: false };
  const end = dayNumber(today)!;
  const from = rawFrom === undefined ? undefined : dayNumber(rawFrom);
  const to = rawTo === undefined ? undefined : dayNumber(rawTo);
  const last = to ?? end;
  const ok =
    (rawFrom === undefined || from !== undefined) &&
    (rawTo === undefined || to !== undefined) &&
    last <= end &&
    (from === undefined || (from <= last && last - from <= STATS_MAX_DAYS - 1));
  if (!ok) return { query: {}, invalid: true };
  return {
    query: {
      ...(from === undefined ? {} : { from: dayString(from) }),
      ...(to === undefined ? {} : { to: dayString(to) }),
    },
    invalid: false,
  };
}

export function hasRange(query: StatsQuery): boolean {
  return query.from !== undefined || query.to !== undefined;
}

/**
 * Şirket paneli "Sonuçlar" dönem seçimi (WEB-113, prototip P2 "Dönem": Son 7/30/90 gün). Adreste `donem=7|30|90`;
 * gün sayısı Go'nun `from`/`to` sorgusuna Europe/Istanbul günüyle çevrilir (bugün dahil, `to` = bugün). Adreste eski
 * `baslangic`/`bitis` varsa onlar geçer (`ozel`); hiçbiri yoksa Go'nun varsayılanı (son 30 gün). Gösterilen aralık yine
 * yanıtın `range`'idir.
 */
export const PERIOD_PARAM = 'donem';
export const STATS_PERIODS = ['7', '30', '90'] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];
export const DEFAULT_PERIOD: StatsPeriod = '30';

export function statsPeriod(
  search: SearchParams,
  today: string,
): StatsRange & { period: StatsPeriod | 'ozel' } {
  const raw = one(search, PERIOD_PARAM);
  const custom = one(search, FROM_PARAM) !== undefined || one(search, TO_PARAM) !== undefined;
  if (custom) return { ...statsRange(search, today), period: 'ozel' };
  if (raw === undefined) return { query: {}, invalid: false, period: DEFAULT_PERIOD };
  if (!(STATS_PERIODS as readonly string[]).includes(raw)) {
    return { query: {}, invalid: true, period: DEFAULT_PERIOD };
  }
  const period = raw as StatsPeriod;
  const end = dayNumber(today)!;
  return {
    query: { from: dayString(end - (Number(period) - 1)), to: today },
    invalid: false,
    period,
  };
}
