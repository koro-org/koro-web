import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetOrgBySlugMockHandler } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { publicOrg } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { resetServerEnvForTests } from '@/lib/env';
import { cacheCalls, digestOf, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);

const { loadOrgBySlug } = await import('./data');
const { requirePublicOrg } = await import('./resolve');
const { toOrgView } = await import('./view');

beforeEach(resetCacheCalls);

describe('toOrgView', () => {
  it('imzalı logo adresi ve https dışı web sitesi görünüme girmez', () => {
    const view = toOrgView(publicOrg({ website_url: 'http://duz.example' }));
    expect(JSON.stringify(view)).not.toContain('X-Amz');
    expect(view.websiteUrl).toBeUndefined();
    expect(toOrgView(publicOrg()).websiteUrl).toBe('https://robotik.example/');
  });

  it('logo yalnız kalıcı public adresten ve public medya origin’indeyse (BE-120)', () => {
    const logo = 'https://media.koro.example/koro-public/org-logo/ab12.webp';
    const dto = publicOrg({ logo_public_url: logo });
    expect(toOrgView(dto, 'https://media.koro.example').logoUrl).toBe(logo);
    expect(toOrgView(dto).logoUrl).toBeUndefined();
    expect(
      toOrgView(publicOrg({ logo_public_url: undefined }), 'https://media.koro.example'),
    ).not.toHaveProperty('logoUrl');
    expect(toOrgView(dto, 'https://cdn.baska.example').logoUrl).toBeUndefined();
  });

  it('şirket alanları yalnız şirkette', () => {
    const club = toOrgView(
      publicOrg({ company: { size_band: '11-50', domain_verified: false, tax_id_valid: false } }),
    );
    expect(club.company).toBeUndefined();
    const company = toOrgView(
      publicOrg({
        kind: 'company',
        company: {
          size_band: '11-50',
          hq_city: 'İstanbul',
          domain_verified: false,
          tax_id_valid: false,
        },
      }),
    );
    expect(company.company).toEqual({ sizeBand: '11-50', hqCity: 'İstanbul' });
  });
});

describe('loadOrgBySlug', () => {
  it('KORO_PUBLIC_MEDIA_ORIGIN verilince kalıcı logo görünüme girer; imzalı adres girmez', async () => {
    vi.stubEnv('KORO_PUBLIC_MEDIA_ORIGIN', 'https://media.koro.example');
    resetServerEnvForTests();
    try {
      const logo = 'https://media.koro.example/koro-public/org-logo/cd34.png';
      server.use(getGetOrgBySlugMockHandler(publicOrg({ logo_public_url: logo })));
      const view = await loadOrgBySlug('odtu-robotik');
      expect(view?.logoUrl).toBe(logo);
      expect(JSON.stringify(view)).not.toContain('X-Amz');
    } finally {
      vi.unstubAllEnvs();
      resetServerEnvForTests();
    }
  });

  it.each([
    ['club', 'club:odtu-robotik'],
    ['company', 'company:odtu-robotik'],
  ] as const)('%s → %s etiketi', async (kind, tag) => {
    server.use(getGetOrgBySlugMockHandler(publicOrg({ kind })));
    expect((await loadOrgBySlug('odtu-robotik'))?.kind).toBe(kind);
    expect(cacheCalls.tags).toEqual([tag]);
  });

  it('public sayfası olmayan tür: etiket yok, kısa ömür', async () => {
    server.use(getGetOrgBySlugMockHandler(publicOrg({ kind: 'university' })));
    expect((await loadOrgBySlug('odtu-robotik'))?.kind).toBe('university');
    expect(cacheCalls.tags).toEqual([]);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it.each(['pending_review', 'closed'] as const)('%s org → null', async (status) => {
    server.use(getGetOrgBySlugMockHandler(publicOrg({ status })));
    expect(await loadOrgBySlug('odtu-robotik')).toBeNull();
  });

  it('askıdaki org görünür, işaretli', async () => {
    server.use(getGetOrgBySlugMockHandler(publicOrg({ status: 'suspended' })));
    expect((await loadOrgBySlug('odtu-robotik'))?.suspended).toBe(true);
  });
});

describe('requirePublicOrg', () => {
  it('biçim dışı slug: API’ye gitmeden 404', async () => {
    for (const slug of ['Büyük', 'a/b', '..', 'x'.repeat(81)]) {
      expect(await digestOf(requirePublicOrg(slug, 'club', 'tr'))).toBe(
        'NEXT_HTTP_ERROR_FALLBACK;404',
      );
    }
  });

  it('bulunamayan org: 404', async () => {
    server.use(problem('get', '/api/v1/orgs/by-slug/yok', { status: 404, code: 'not_found' }));
    expect(await digestOf(requirePublicOrg('yok', 'club', 'tr'))).toBe(
      'NEXT_HTTP_ERROR_FALLBACK;404',
    );
  });

  it('başka türün slug’ı: o türün sayfasına 308', async () => {
    server.use(getGetOrgBySlugMockHandler(publicOrg({ kind: 'company', slug: 'acme' })));
    const digest = await digestOf(requirePublicOrg('acme', 'club', 'en'));
    expect(digest).toContain('NEXT_REDIRECT');
    expect(digest).toContain('/en/sirketler/acme');
    expect(digest).toContain('308');
  });

  it('sayfası olmayan tür (üniversite): 404', async () => {
    server.use(getGetOrgBySlugMockHandler(publicOrg({ kind: 'university', slug: 'odtu' })));
    expect(await digestOf(requirePublicOrg('odtu', 'club', 'tr'))).toBe(
      'NEXT_HTTP_ERROR_FALLBACK;404',
    );
  });

  it('doğru tür: görünüm', async () => {
    server.use(getGetOrgBySlugMockHandler(publicOrg()));
    expect((await requirePublicOrg('odtu-robotik', 'club', 'tr')).name).toBe('ODTÜ Robotik');
  });
});
