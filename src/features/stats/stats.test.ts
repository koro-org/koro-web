import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';
import type { MetricDTO } from '@/lib/api/generated/model';

import { isFiltered, keepKnown, rangeSearch, STATS_CLUB_CATEGORIES, statsFilters } from './filters';
import { estimateView, labelOr, metricFraction, metricView, splitNorthStar } from './format';
import { hasQueues, queueRows } from './queues';
import { statsRange } from './range';

const serverFetch = vi.fn();

vi.mock('@/lib/api/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/api/http')>('@/lib/api/http')),
  serverFetch: (...args: unknown[]) => serverFetch(...args),
}));
vi.mock('@/i18n/navigation', () => ({ redirect: vi.fn() }));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'tr' }));

const { readQueues, readStats } = await import('./server/read');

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

const U1 = '0192f0a4-1111-7000-8000-0000000000a1';
const U2 = '0192f0a4-1111-7000-8000-0000000000a2';

describe('statsFilters (WEB-085)', () => {
  it('panelin süzgeçleri Türkçe adlarla okunur; başka panelin süzgeci yok sayılır', () => {
    expect(statsFilters({ universite: U1, bolum: U2, sinif: '3', kulup: U1 }, 'company')).toEqual({
      query: { university_id: U1, department_id: U2, class_year: '3' },
      rejected: {},
    });
    expect(statsFilters({ etkinlik: U1, universite: U2 }, 'club')).toEqual({
      query: { event_id: U1 },
      rejected: {},
    });
    expect(statsFilters({ fakulte: U1, kulup: U2 }, 'university').query).toEqual({
      faculty_id: U1,
      club_id: U2,
    });
    expect(statsFilters({}, 'company')).toEqual({ query: {}, rejected: {} });
  });

  it("Go'nun 422 vereceği biçim önden düşer ve nedeniyle işaretlenir", () => {
    expect(statsFilters({ universite: 'odtu', sinif: '9' }, 'company')).toEqual({
      query: {},
      rejected: { university_id: 'invalid', class_year: 'invalid' },
    });
    expect(statsFilters({ etkinlik: U1.toUpperCase() }, 'club').rejected).toEqual({
      event_id: 'invalid',
    });
  });

  it('üniversitede fakülte + bölüm: bölüm düşer (Go query.department_id)', () => {
    expect(statsFilters({ fakulte: U1, bolum: U2 }, 'university')).toEqual({
      query: { faculty_id: U1 },
      rejected: { department_id: 'conflict' },
    });
  });

  it('şirkette kulüp kategorisi (BE-207): yalnız sözleşmenin dokuz değeri, hassas ve "Diğer" düşer', () => {
    expect(STATS_CLUB_CATEGORIES).toHaveLength(9);
    for (const sensitive of ['religious', 'political', 'identity', 'other']) {
      expect(STATS_CLUB_CATEGORIES).not.toContain(sensitive);
    }
    expect(statsFilters({ kategori: 'technology' }, 'company')).toEqual({
      query: { club_category: 'technology' },
      rejected: {},
    });
    expect(statsFilters({ kategori: 'religious' }, 'company')).toEqual({
      query: {},
      rejected: { club_category: 'invalid' },
    });
    expect(statsFilters({ kategori: 'technology' }, 'university')).toEqual({
      query: {},
      rejected: {},
    });
  });

  it('şirkette üniversitesiz bölüm düşer', () => {
    expect(statsFilters({ bolum: U2 }, 'company')).toEqual({
      query: {},
      rejected: { department_id: 'needsUniversity' },
    });
  });

  it('listede olmayan değer düşer; liste yoksa karar Go’nun', () => {
    const f = statsFilters({ universite: U1 }, 'company');
    expect(keepKnown(f, 'university_id', [U2])).toEqual({
      query: {},
      rejected: { university_id: 'unknown' },
    });
    expect(keepKnown(f, 'university_id', [U1])).toBe(f);
    expect(keepKnown(f, 'university_id', undefined)).toBe(f);
  });

  it('uygulanan süzgeç ve aralığı koruyan arama', () => {
    expect(isFiltered({})).toBe(false);
    expect(isFiltered({ club_id: U1 }, ['faculty_id', 'department_id'])).toBe(false);
    expect(isFiltered({ club_id: U1 }, ['club_id'])).toBe(true);
    expect(rangeSearch({ from: '2026-10-01' })).toEqual({ baslangic: '2026-10-01' });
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
      rejected: {},
      applied: {},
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
    expect(read).toEqual({
      data: { range: { from: 'a', to: 'b' } },
      invalid: true,
      rejected: {},
      applied: {},
    });
    expect(serverFetch.mock.calls.map((c) => c[0])).toEqual([
      '/api/v1/admin/stats?from=2026-10-01',
      '/api/v1/admin/stats?',
    ]);
  });

  const fieldError = (location: string) =>
    new ApiError(422, { code: 'validation_failed', errors: [{ location, message: 'x' }] });

  it('Go bir süzgeci reddederse (422 query.<ad>) yalnız o düşer, aralık ve öteki süzgeçler kalır', async () => {
    serverFetch
      .mockRejectedValueOnce(fieldError('query.event_id'))
      .mockResolvedValueOnce({ status: 200, data: { range: { from: 'a', to: 'b' } } });
    const read = await readStats<R>(
      url,
      { query: { from: '2026-10-01' }, invalid: false },
      { query: { event_id: U1 }, rejected: {} },
    );
    expect(read).toEqual({
      data: { range: { from: 'a', to: 'b' } },
      invalid: false,
      rejected: { event_id: 'invalid' },
      applied: {},
    });
    expect(serverFetch.mock.calls.map((c) => c[0])).toEqual([
      `/api/v1/admin/stats?from=2026-10-01&event_id=${U1}`,
      '/api/v1/admin/stats?from=2026-10-01',
    ]);
  });

  it('aralık reddinde süzgeçler korunur; ön elemenin nedenleri taşınır', async () => {
    serverFetch
      .mockRejectedValueOnce(fieldError('query.from'))
      .mockResolvedValueOnce({ status: 200, data: { range: { from: 'a', to: 'b' } } });
    const read = await readStats<R>(
      url,
      { query: { from: '2026-10-01' }, invalid: false },
      { query: { club_id: U1 }, rejected: { department_id: 'conflict' } },
    );
    expect(read).toMatchObject({
      invalid: true,
      rejected: { department_id: 'conflict' },
      applied: { club_id: U1 },
    });
    expect(serverFetch.mock.calls[1]![0]).toBe(`/api/v1/admin/stats?club_id=${U1}`);
  });

  it('aralıksız okumada konumsuz 422: süzgeçlerin hepsi düşer', async () => {
    serverFetch
      .mockRejectedValueOnce(new ApiError(422, { code: 'validation_failed' }))
      .mockResolvedValueOnce({ status: 200, data: { range: { from: 'a', to: 'b' } } });
    const read = await readStats<R>(
      url,
      { query: {}, invalid: false },
      { query: { university_id: U1, class_year: '2' }, rejected: {} },
    );
    expect(read).toMatchObject({
      invalid: false,
      rejected: { university_id: 'invalid', class_year: 'invalid' },
      applied: {},
    });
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

describe('kuyruk kartı (BE-196, WEB-086)', () => {
  const none = {
    org_reviews: null,
    club_claims: null,
    content_reports: null,
    kvkk_requests: null,
    student_documents: null,
    tax_id_reviews: null,
  };

  it('null satır düşer, 0 kalır; sıra ve hedefler sabit', () => {
    const rows = queueRows({ ...none, content_reports: 0, org_reviews: 3 }, false);
    expect(rows.map((r) => [r.key, r.value])).toEqual([
      ['orgReviews', 3],
      ['contentReports', 0],
    ]);
    expect(rows[0]!.href).toEqual({
      pathname: '/admin/kuruluslar',
      query: { durum: 'pending_review' },
    });
  });

  it('vergi kimliği incelemesi (BE-206, WEB-091): kuruluş kuyruğundan sonra, süzgeçli listeye', () => {
    const rows = queueRows({ ...none, org_reviews: 1, tax_id_reviews: 0, club_claims: 2 }, false);
    expect(rows.map((r) => [r.key, r.value])).toEqual([
      ['orgReviews', 1],
      ['taxIdReviews', 0],
      ['clubClaims', 2],
    ]);
    expect(rows[1]!.href).toEqual({
      pathname: '/admin/kuruluslar',
      query: { 'vergi-incelemesi': '1' },
    });
    expect(queueRows({ ...none, org_reviews: 1 }, false).map((r) => r.key)).toEqual(['orgReviews']);
  });

  it('dpo olmayan platform yöneticisinde KVKK satırı "ikinci onay" anahtarıyla', () => {
    expect(queueRows({ ...none, kvkk_requests: 2 }, true).map((r) => r.key)).toEqual([
      'kvkkRequestsSecondApproval',
    ]);
    expect(queueRows({ ...none, kvkk_requests: 2 }, false).map((r) => r.key)).toEqual([
      'kvkkRequests',
    ]);
  });

  it('okuma ikincil: 403/404/429 → kart yok, diğer hata sayfaya düşer', async () => {
    serverFetch.mockReset();
    const q = { ...none, org_reviews: 1 };
    serverFetch.mockResolvedValue({ status: 200, data: q });
    await expect(readQueues()).resolves.toEqual(q);
    expect(serverFetch.mock.calls[0]![0]).toBe('/api/v1/admin/queues');
    for (const status of [403, 404, 429]) {
      serverFetch.mockRejectedValue(new ApiError(status, null));
      await expect(readQueues()).resolves.toBeNull();
    }
    serverFetch.mockRejectedValue(new ApiError(500, null));
    await expect(readQueues()).rejects.toThrow();
  });

  it('hepsi null (finans, talent) → kart yok', () => {
    expect(hasQueues(none)).toBe(false);
    expect(hasQueues({ ...none, student_documents: 0 })).toBe(true);
  });
});
