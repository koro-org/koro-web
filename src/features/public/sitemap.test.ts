import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import { getSearchOrgsMockHandler } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import type { ImportedEventDTO } from '@/lib/api/generated/model';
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

const IMPORTED_ID = '0190a000-0000-7000-8000-0000000092a1';

const imported = (id: string, clubId?: string): ImportedEventDTO => ({
  id,
  kind: 'imported',
  label: 'Otomatik toplandı',
  ended: false,
  title: 'Robotik Atölyesi',
  starts_at: '2026-12-05T13:00:00Z',
  all_day: false,
  category: 'workshop',
  source_url: 'https://kulupler.ornek.edu.tr/etkinlik/1',
  source_host: 'kulupler.ornek.edu.tr',
  source_kind: 'web',
  source_handle: 'kulupler.ornek.edu.tr',
  first_seen_at: '2026-11-20T09:00:00Z',
  university_id: UNIVERSITY_ID,
  ...(clubId ? { club: { id: clubId, name: clubId, slug: clubId } } : {}),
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
      getListImportedEventsMockHandler({ items: [imported(IMPORTED_ID, 'robotik')] }),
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
      `/etkinlikler/toplanan/${IMPORTED_ID}`,
      '/universiteler',
      `/universiteler/${UNIVERSITY_ID}`,
    ]);
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['hours']);
  });

  it('toplanan etkinlikler: imleçle dolaşılır, hassas ya da bilinmeyen kulübün kaydı girmez', async () => {
    const ids = [1, 2, 3, 4].map((n) => `0190a000-0000-7000-8000-00000000000${n}`);
    const cursors: (string | null)[] = [];
    server.use(
      getListClubsMockHandler({ items: [club('robotik'), club('inanc', true)] }),
      getSearchOrgsMockHandler({ items: [] }),
      getListEventsMockHandler({ items: [] }),
      getListUniversitiesMockHandler({ items: [] }),
      getListImportedEventsMockHandler(({ request }) => {
        const query = new URL(request.url).searchParams;
        cursors.push(query.get('cursor'));
        expect(query.get('limit')).toBe('100');
        return query.get('cursor')
          ? { items: [imported(ids[2]!), imported(ids[3]!, 'listede-yok'), imported('x')] }
          : {
              items: [imported(ids[0]!, 'robotik'), imported(ids[1]!, 'inanc')],
              next_cursor: 'c2',
            };
      }),
    );
    const paths = await loadSitemapPaths();
    expect(paths.filter((p) => p.includes('/toplanan/'))).toEqual([
      `/etkinlikler/toplanan/${ids[0]}`,
      `/etkinlikler/toplanan/${ids[2]}`,
    ]);
    expect(cursors).toEqual([null, 'c2']);
  });

  it('yalnız toplama ucu okunamazsa öteki adresler yayımlanır, eksik harita kısa ömürlü (WEB-136)', async () => {
    server.use(
      getListClubsMockHandler({ items: [club('robotik')] }),
      getSearchOrgsMockHandler({ items: [] }),
      getListEventsMockHandler({ items: [] }),
      problem('get', '/api/v1/imported-events', { status: 503, code: 'unavailable' }),
      getListUniversitiesMockHandler({ items: [] }),
    );
    expect(await loadSitemapPaths()).toEqual([
      '/kulupler',
      '/kulupler/robotik',
      '/sirketler',
      '/etkinlikler',
      '/universiteler',
    ]);
    expect(cacheCalls.life).toEqual(['hours', 'minutes']);
  });

  it('Go hatasında fırlar (boş sitemap yayımlanmaz)', async () => {
    server.use(
      problem('get', '/api/v1/clubs', { status: 503, code: 'unavailable' }),
      getSearchOrgsMockHandler({ items: [] }),
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
      getListUniversitiesMockHandler({ items: [] }),
    );
    await expect(loadSitemapPaths()).rejects.toMatchObject({ status: 503 });
  });
});
