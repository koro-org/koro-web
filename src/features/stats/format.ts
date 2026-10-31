import type { AudienceCountDTO, MetricDTO } from '@/lib/api/generated/model';

/**
 * Panel istatistiklerinin gösterim kararları (WEB-049; saf, birim testli). Bütün sayılar Go'nundur (BE-163/164):
 * istemci toplamaz, oran hesaplamaz, yuvarlamaz, eksik sayıyı tahmin etmez; yalnız hangi metnin gösterileceğini seçer.
 *
 * - Kişi tahmini (`AudienceCountDTO`: k ≥ 10 + kova): 10 altı → "< 10", üstü → "N+" (Go aşağı yuvarlamıştır).
 * - Oran 0–1 (Go üç ondalık) → yüzde; `null` (payda yok) → "—".
 * - Ürün ölçümü (`MetricDTO`): `suppressed` → "10'dan az kişi, gösterilmiyor"; `value: null` → "veri yok";
 *   birim `count`/`ratio`/`average`/`kurus` (tam kuruş; `lib/money.ts` ile biçimlenir).
 */
export type EstimateView = { kind: 'below' } | { kind: 'atLeast'; count: number };

export function estimateView(estimate: AudienceCountDTO): EstimateView {
  if (estimate.below_threshold || estimate.count === null) return { kind: 'below' };
  return { kind: 'atLeast', count: estimate.count };
}

export type MetricView =
  | { kind: 'suppressed' }
  | { kind: 'none' }
  | { kind: 'count' | 'ratio' | 'average'; value: number }
  | { kind: 'money'; kurus: number };

export function metricView(metric: MetricDTO): MetricView {
  if (metric.suppressed) return { kind: 'suppressed' };
  if (metric.value === null) return { kind: 'none' };
  switch (metric.unit) {
    case 'kurus':
      // Go tam kuruş verir; tam sayı değilse tutar uydurulmaz.
      return Number.isSafeInteger(metric.value)
        ? { kind: 'money', kurus: metric.value }
        : { kind: 'none' };
    case 'count':
    case 'ratio':
    case 'average':
      return { kind: metric.unit, value: metric.value };
    default:
      return { kind: 'none' };
  }
}

/** Oran ölçümünün pay/payda ipucu: ikisi de varsa (bastırılmamış) gösterilir. */
export function metricFraction(
  metric: MetricDTO,
): { numerator: number; denominator: number } | null {
  if (metric.suppressed || metric.unit === 'count' || metric.unit === 'kurus') return null;
  if (metric.numerator === null || metric.denominator === null) return null;
  return { numerator: metric.numerator, denominator: metric.denominator };
}

/** SR §6 kuzey yıldızı (BE-164): sayfanın başında ayrı gösterilir. */
export const NORTH_STAR = 'engaged_verified_students';

export function splitNorthStar(period: readonly MetricDTO[]): {
  northStar?: MetricDTO;
  rest: MetricDTO[];
} {
  return {
    northStar: period.find((m) => m.metric === NORTH_STAR),
    rest: period.filter((m) => m.metric !== NORTH_STAR),
  };
}

/** Çevirisi olan anahtarın metni, yoksa Go'nun ham değeri (yeni enum değeri sayfayı düşürmez). */
export function labelOr(
  t: { has: (key: never) => boolean; (key: never): string },
  prefix: string,
  key: string,
): string {
  const full = (prefix ? `${prefix}.${key}` : key) as never;
  return t.has(full) ? t(full) : key;
}
