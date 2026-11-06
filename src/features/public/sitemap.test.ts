import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getSearchOrgsMockHandler } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { EVENT_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);

const { collectPages, loadSitemapPaths } = await import('./sitemap');

beforeEach(resetCacheCalls);

const UNIVERSITY_ID = '0192f0a4-3333-7000-8000-000000000003';

const club = (slug: string, membership_private = false) => ({
  club_id: slug,
  name: slug,
  slug,
  university_id: 'u',
  category: 'other',
  join_policy: 'open' as const,
  claim_status: 'claimed' as const,
  membership_private,
  member_count: null,
});

describe('collectPages', () => {
  it('imleci izler ve sayfa sınırında durur', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/v1/x', ({ request }) => {
        calls++;
        const c = Number(new URL(request.url).searchParams.get('c') ?? 0);
        return HttpResponse.json({ items: [c], next_cursor: String(c + 1) });
      }),
    );
    const items = await collectPages<number>((c) => `/api/v1/x${c ? `?c=${c}` : ''}`, 3);
    expect(items).toEqual([0, 1, 2]);
    expect(calls).toBe(3);
  });
});

describe('loadSitemapPaths', () => {
  it('listeler + ayrıntılar; hassas kulüp girmez; sitemap etiketi', async () => {
    server.use(
      getListClubsMockHandler({ items: [club('robotik'), club('inanc', true)] }),
      getSearchOrgsMockHandler({
        items: [{ org_id: 'c', kind: 'company', name: 'Acme', slug: 'acme', verified: true }],
      }),
      getListEventsMockHandler({
        items: [{ ...publicEvent(), visibility: 'public' }],
      }),
      getListUniversitiesMockHandler({
        items: [
          {
            university_id: UNIVERSITY_ID,
            org_id: 'o',
            name: 'Örnek Üniversitesi',
            city: 'Ankara',
            type: 'state',
          },
          // Biçim dışı kimliğin sayfası açılmaz: sitemap'e girmez.
          { university_id: 'x', org_id: 'o', name: 'Bozuk', city: 'Ankara', type: 'state' },
        ],
      }),
    );
    expect(await loadSitemapPaths()).toEqual([
      '/kulupler',
      '/kulupler/robotik',
      '/sirketler',
      '/sirketler/acme',
      '/etkinlikler',
      `/etkinlikler/${EVENT_ID}-go-atolyesi`,
      '/universiteler',
      `/universiteler/${UNIVERSITY_ID}`,
    ]);
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['hours']);
  });

  it('Go hatasında fırlar (boş sitemap yayımlanmaz)', async () => {
    server.use(
      problem('get', '/api/v1/clubs', { status: 503, code: 'unavailable' }),
      getSearchOrgsMockHandler({ items: [] }),
      getListEventsMockHandler({ items: [] }),
      getListUniversitiesMockHandler({ items: [] }),
    );
    await expect(loadSitemapPaths()).rejects.toMatchObject({ status: 503 });
  });
});
