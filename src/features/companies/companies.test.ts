import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListCompaniesMockHandler,
  getListCompanySectorsMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { publicOrg } from '@/test/fixtures/public';
import { server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);

const { loadCompanyCities, loadCompanyList, loadCompanySectors } = await import('./data');
const { sectorName } = await import('./sectors');
const { asSizeBand, companyJsonLd, employeeRange } = await import('./view');
const { toOrgView } = await import('@/features/orgs/view');

beforeEach(resetCacheCalls);

describe('şirket görünümü', () => {
  it('çalışan aralığı', () => {
    expect(asSizeBand('51-200')).toBe('51-200');
    expect(asSizeBand('çok')).toBeUndefined();
    expect(employeeRange('11-50')).toEqual({ minValue: 11, maxValue: 50 });
    expect(employeeRange('1000+')).toEqual({ minValue: 1000 });
  });

  it('JSON-LD Organization', () => {
    const org = toOrgView(
      publicOrg({
        kind: 'company',
        name: 'Acme',
        slug: 'acme',
        company: {
          size_band: '1000+',
          hq_city: 'İstanbul',
          domain_verified: false,
          tax_id_valid: false,
        },
      }),
    );
    expect(companyJsonLd(org, 'https://koro.example/sirketler/acme')).toMatchObject({
      '@type': 'Organization',
      name: 'Acme',
      address: { addressLocality: 'İstanbul' },
      numberOfEmployees: { '@type': 'QuantitativeValue', minValue: 1000 },
    });
  });
});

describe('sektör kataloğu (listCompanySectors; BE-243)', () => {
  const items = [
    { code: 'education', name_tr: 'Eğitim', name_en: 'Education' },
    { code: 'healthcare', name_tr: 'Sağlık hizmetleri', name_en: 'Healthcare services' },
    { code: 'agriculture', name_tr: 'Tarım ve hayvancılık', name_en: 'Agriculture and livestock' },
    { code: 'other', name_tr: 'Diğer', name_en: 'Other' },
  ];

  it('okurun dilinde ve o dilin sırasıyla, "Diğer" sonda; saatlik önbellek', async () => {
    server.use(getListCompanySectorsMockHandler({ items }));
    expect((await loadCompanySectors('tr')).map((s) => s.label)).toEqual([
      'Eğitim',
      'Sağlık hizmetleri',
      'Tarım ve hayvancılık',
      'Diğer',
    ]);
    expect((await loadCompanySectors('en')).map((s) => s.value)).toEqual([
      'agriculture',
      'education',
      'healthcare',
      'other',
    ]);
    expect(cacheCalls.tags).toEqual([]);
  });

  it('katalogda olmayan eski kodun adı yok', async () => {
    server.use(getListCompanySectorsMockHandler({ items }));
    const options = await loadCompanySectors('tr');
    expect(sectorName(options, 'education')).toBe('Eğitim');
    expect(sectorName(options, 'yazilim')).toBeUndefined();
    expect(sectorName(options, undefined)).toBeUndefined();
  });
});

describe('loadCompanyList', () => {
  it('listCompanies (BE-120) ad sırası; başka tür süzülür; sitemap etiketi', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getListCompaniesMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return {
          items: [
            { org_id: '1', kind: 'company', name: 'Acme', slug: 'acme', verified: true },
            { org_id: '2', kind: 'club', name: 'Yanlış', slug: 'yanlis', verified: false },
          ],
        };
      }),
    );
    expect(await loadCompanyList()).toEqual({
      items: [{ orgId: '1', name: 'Acme', slug: 'acme', city: undefined, verified: true }],
      nextCursor: undefined,
    });
    expect(query?.get('sort')).toBe('name');
    expect(query?.has('kind')).toBe(false);
    expect(cacheCalls.tags).toEqual(['sitemap']);
  });

  it('süzgeç de listCompanies ucuna gider (BE-184)', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getListCompaniesMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return { items: [] };
      }),
    );
    await loadCompanyList('c2', 25, { q: 'acme', city: 'Van' });
    expect(Object.fromEntries(query!)).toEqual({
      q: 'acme',
      city: 'Van',
      sort: 'name',
      limit: '25',
      cursor: 'c2',
    });
  });
});

describe('loadCompanyCities (WEB-112)', () => {
  it('bütün sayfaları en büyük boyutla dolaşır, yalnız şirketlerin şehirleri; saatlik, sitemap etiketi', async () => {
    const seen: (string | null)[] = [];
    server.use(
      getListCompaniesMockHandler(({ request }) => {
        const query = new URL(request.url).searchParams;
        expect(query.get('limit')).toBe('100');
        seen.push(query.get('cursor'));
        return query.get('cursor')
          ? { items: [{ org_id: '3', kind: 'company', name: 'C', slug: 'c', verified: false }] }
          : {
              items: [
                {
                  org_id: '1',
                  kind: 'company',
                  name: 'A',
                  slug: 'a',
                  city: 'Van',
                  verified: false,
                },
                { org_id: '2', kind: 'club', name: 'B', slug: 'b', city: 'Muş', verified: false },
              ],
              next_cursor: 'n',
            };
      }),
    );
    expect(await loadCompanyCities()).toEqual(['Van', undefined]);
    expect(seen).toEqual([null, 'n']);
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['hours']);
  });
});
