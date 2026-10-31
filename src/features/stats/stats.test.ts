import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';
import type { MetricDTO } from '@/lib/api/generated/model';

import { estimateView, labelOr, metricFraction, metricView, splitNorthStar } from './format';
import { statsRange } from './range';

const serverFetch = vi.fn();

vi.mock('@/lib/api/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/api/http')>('@/lib/api/http')),
  serverFetch: (...args: unknown[]) => serverFetch(...args),
}));
vi.mock('@/i18n/navigation', () => ({ redirect: vi.fn() }));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'tr' }));

const { readStats } = await import('./server/read');

const TODAY = '2026-11-01';

describe('statsRange', () => {
  it('süzgeç yoksa sorgu boş: varsayılanı Go seçer', () => {
    expect(statsRange({}, TODAY)).toEqual({ query: {}, invalid: false });
    expect(statsRange({ baslangic: '  ', bitis: '' }, TODAY)).toEqual({
      query: {},
      invalid: false,
    });
  });

  it('geçerli günler aynen gider; tek uç da geçerli', () => {
    expect(statsRange({ baslangic: '2026-10-01', bitis: '2026-10-31' }, TODAY)).toEqual({
      query: { from: '2026-10-01', to: '2026-10-31' },
      invalid: false,
    });
    expect(statsRange({ baslangic: '2026-10-01' }, TODAY).query).toEqual({ from: '2026-10-01' });
    expect(statsRange({ bitis: '2026-10-31' }, TODAY).query).toEqual({ to: '2026-10-31' });
    // 366 gün (iki uç dahil) sınırda geçerli.
    expect(statsRange({ baslangic: '2025-11-01', bitis: TODAY }, TODAY).invalid).toBe(false);
  });

  it("Go'nun 422 vereceği aralık elenir ve işaretlenir", () => {
    for (const search of [
      { baslangic: '2026-02-31' },
      { baslangic: 'dün' },
      { baslangic: '2026-10-10', bitis: '2026-10-01' },
      { baslangic: '2025-10-31', bitis: TODAY },
      { bitis: '2026-11-02' },
      { baslangic: '2026-11-05' },
    ]) {
      expect(statsRange(search, TODAY), JSON.stringify(search)).toEqual({
        query: {},
        invalid: true,
      });
    }
  });
});

const metric = (over: Partial<MetricDTO>): MetricDTO => ({
  metric: 'x',
  unit: 'count',
  numerator: 12,
  denominator: null,
  value: 12,
  suppressed: false,
  ...over,
});

describe('gösterim kararları', () => {
  it('kişi tahmini: 10 altı "< 10", üstü Go’nun yuvarladığı sayı', () => {
    expect(estimateView({ below_threshold: true, count: null })).toEqual({ kind: 'below' });
    expect(estimateView({ below_threshold: false, count: null })).toEqual({ kind: 'below' });
    expect(estimateView({ below_threshold: false, count: 150 })).toEqual({
      kind: 'atLeast',
      count: 150,
    });
  });

  it('ürün ölçümü: bastırılmış, veri yok, birimler', () => {
    expect(metricView(metric({ suppressed: true, value: null, numerator: null }))).toEqual({
      kind: 'suppressed',
    });
    expect(metricView(metric({ value: null }))).toEqual({ kind: 'none' });
    expect(metricView(metric({ unit: 'ratio', value: 0.42 }))).toEqual({
      kind: 'ratio',
      value: 0.42,
    });
    expect(metricView(metric({ unit: 'average', value: 12.5 }))).toEqual({
      kind: 'average',
      value: 12.5,
    });
    expect(metricView(metric({ unit: 'kurus', value: 1234567 }))).toEqual({
      kind: 'money',
      kurus: 1234567,
    });
    // Tam kuruş değilse tutar uydurulmaz.
    expect(metricView(metric({ unit: 'kurus', value: 12.5 }))).toEqual({ kind: 'none' });
  });

  it('pay/payda yalnız oran ve ortalamada, bastırılmamışsa', () => {
    expect(metricFraction(metric({ unit: 'ratio', denominator: 40, value: 0.3 }))).toEqual({
      numerator: 12,
      denominator: 40,
    });
    expect(metricFraction(metric({ unit: 'count' }))).toBeNull();
    expect(metricFraction(metric({ unit: 'ratio', suppressed: true, numerator: null }))).toBeNull();
  });

  it('kuzey yıldızı ayrılır', () => {
    const ns = metric({ metric: 'engaged_verified_students' });
    const other = metric({ metric: 'paying_companies' });
    expect(splitNorthStar([other, ns])).toEqual({ northStar: ns, rest: [other] });
  });

  it('çevirisi olmayan enum değeri ham kalır', () => {
    const t = Object.assign((key: string) => `T:${key}`, {
      has: (key: string) => key === 'a.known',
    });
    expect(labelOr(t as never, 'a', 'known')).toBe('T:a.known');
    expect(labelOr(t as never, 'a', 'new_value')).toBe('new_value');
  });
});

describe('readStats', () => {
  type R = { status: 200; data: { range: { from: string; to: string } } };
  const url = (q: { from?: string; to?: string }) =>
    `/api/v1/admin/stats?${new URLSearchParams(q as Record<string, string>)}`;

  beforeEach(() => {
    serverFetch.mockReset();
  });

  it('başarılı okuma; geçersiz aralık işareti korunur', async () => {
    serverFetch.mockResolvedValue({ status: 200, data: { range: { from: 'a', to: 'b' } } });
    await expect(readStats<R>(url, { query: {}, invalid: true })).resolves.toEqual({
      data: { range: { from: 'a', to: 'b' } },
      invalid: true,
    });
  });

  it('403/404 → null (bölüm gizlenir, sayfa düşmez)', async () => {
    serverFetch.mockRejectedValue(new ApiError(403, { code: 'authz.forbidden' }));
    await expect(readStats<R>(url, { query: {}, invalid: false })).resolves.toBeNull();
    serverFetch.mockRejectedValue(new ApiError(404, { code: 'not_found' }));
    await expect(readStats<R>(url, { query: {}, invalid: false })).resolves.toBeNull();
  });

  it('Go aralığı reddederse (422) varsayılanla bir kez daha okunur', async () => {
    serverFetch
      .mockRejectedValueOnce(new ApiError(422, { code: 'kvkk.invalid_period' }))
      .mockResolvedValueOnce({ status: 200, data: { range: { from: 'a', to: 'b' } } });
    const read = await readStats<R>(url, { query: { from: '2026-10-01' }, invalid: false });
    expect(read).toEqual({ data: { range: { from: 'a', to: 'b' } }, invalid: true });
    expect(serverFetch.mock.calls.map((c) => c[0])).toEqual([
      '/api/v1/admin/stats?from=2026-10-01',
      '/api/v1/admin/stats?',
    ]);
  });

  it('süzgeçsiz okumada 422 ve diğer hatalar fırlar', async () => {
    serverFetch.mockRejectedValue(new ApiError(422, { code: 'validation_failed' }));
    await expect(readStats<R>(url, { query: {}, invalid: false })).rejects.toBeInstanceOf(ApiError);
    serverFetch.mockRejectedValue(new ApiError(503, { code: 'unavailable' }));
    await expect(
      readStats<R>(url, { query: { from: '2026-10-01' }, invalid: false }),
    ).rejects.toMatchObject({ status: 503 });
  });
});
