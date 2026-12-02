import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetClubMockHandler,
  getListClubsMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { CLUB_ORG_ID, publicClub, publicOrg } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);

const { loadClub, loadClubList } = await import('./data');
const { clubJsonLd } = await import('./seo');
const { toClubCardView, toClubView } = await import('./view');

beforeEach(resetCacheCalls);

describe('toClubView', () => {
  it('yalnız https sosyal bağlantılar, sıralı', () => {
    expect(toClubView(publicClub()).socialLinks).toEqual([
      { network: 'instagram', url: 'https://instagram.com/robotik' },
    ]);
  });

  it('hassas kulüpte üye sayısı hiç gösterilmez', () => {
    const view = toClubView(publicClub({ membership_private: true, member_count: 50 }));
    expect(view.memberCount).toBeNull();
    const card = toClubCardView({
      club_id: CLUB_ORG_ID,
      name: 'x',
      slug: 'x',
      university_id: 'u',
      category: 'religious',
      join_policy: 'approval',
      claim_status: 'claimed',
      membership_private: true,
      member_count: 50,
    });
    expect(card.memberCount).toBeNull();
  });

  it('JSON-LD Organization: üniversite bağlı, üye sayısı yok', () => {
    const ld = clubJsonLd(toClubView(publicClub()), 'https://koro.example/kulupler/odtu-robotik');
    expect(ld).toMatchObject({
      '@type': 'Organization',
      name: 'ODTÜ Robotik',
      foundingDate: '2004',
      parentOrganization: { '@type': 'CollegeOrUniversity', name: 'Orta Doğu Teknik Üniversitesi' },
      sameAs: ['https://robotik.example/', 'https://instagram.com/robotik'],
    });
    expect(JSON.stringify(ld)).not.toContain('42');
  });
});

describe('loadClub', () => {
  it('club:<slug> etiketi (Go webcache ile birebir)', async () => {
    server.use(getGetClubMockHandler(publicClub()));
    expect((await loadClub(CLUB_ORG_ID))?.org.name).toBe('ODTÜ Robotik');
    expect(cacheCalls.tags).toEqual(['club:odtu-robotik']);
  });

  it('404 → null; kapalı org → null', async () => {
    server.use(problem('get', `/api/v1/clubs/${CLUB_ORG_ID}`, { status: 404, code: 'not_found' }));
    expect(await loadClub(CLUB_ORG_ID)).toBeNull();
    server.use(getGetClubMockHandler(publicClub({ org: publicOrg({ status: 'closed' }) })));
    expect(await loadClub(CLUB_ORG_ID)).toBeNull();
    expect(cacheCalls.tags).toEqual([]);
  });
});

describe('loadClubList', () => {
  it('ad sırası, sitemap etiketi, sonraki imleç', async () => {
    let params = new URLSearchParams();
    server.use(
      getListClubsMockHandler(({ request }) => {
        params = new URL(request.url).searchParams;
        return {
          items: [
            {
              club_id: CLUB_ORG_ID,
              name: 'ODTÜ Robotik',
              slug: 'odtu-robotik',
              university_id: 'u1',
              category: 'technology',
              join_policy: 'open',
              claim_status: 'claimed',
              membership_private: false,
              member_count: null,
            },
          ],
          next_cursor: 'c2',
        };
      }),
    );
    expect(await loadClubList()).toEqual({
      items: [
        {
          orgId: CLUB_ORG_ID,
          name: 'ODTÜ Robotik',
          slug: 'odtu-robotik',
          category: 'technology',
          memberCount: null,
          claimed: true,
          universityId: 'u1',
        },
      ],
      nextCursor: 'c2',
    });
    expect(params.get('sort')).toBe('name');
    expect(params.get('cursor')).toBeNull();
    expect(cacheCalls.tags).toEqual(['sitemap']);
  });

  it('süzgeçler Go parametreleri olarak gider; ad sırası ve sitemap etiketi korunur (WEB-069)', async () => {
    let params = new URLSearchParams();
    server.use(
      getListClubsMockHandler(({ request }) => {
        params = new URL(request.url).searchParams;
        return { items: [] };
      }),
    );
    await loadClubList('c1', undefined, {
      q: 'satranç',
      university_id: 'u1',
      category: 'technology',
      claimed: 'false',
    });
    expect(Object.fromEntries(params)).toMatchObject({
      q: 'satranç',
      university_id: 'u1',
      category: 'technology',
      claimed: 'false',
      sort: 'name',
      cursor: 'c1',
    });
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('geçersiz imleç (422) → null', async () => {
    server.use(problem('get', '/api/v1/clubs', { status: 422, code: 'validation_failed' }));
    expect(await loadClubList('bozuk')).toBeNull();
  });
});
