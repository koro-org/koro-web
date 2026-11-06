import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListClubsMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import {
  getGetEventMockHandler,
  getListEventsMockHandler,
  getListEventsResponseMock,
} from '@/lib/api/generated/endpoints/events/events.msw';
import { CLUB_ORG_ID, EVENT_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, digestOf, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));

const { loadEvent, loadEventList, loadOrgEvents, searchEvents } = await import('./data');
const { requirePublicEvent } = await import('./resolve');

beforeEach(() => {
  resetCacheCalls();
  incoming.headers = new Headers();
});

describe('loadEvent', () => {
  it('cookie’siz okur; etiketler etkinlik + düzenleyen org (eventPageTags)', async () => {
    let cookie: string | null = 'unset';
    server.use(
      getGetEventMockHandler(({ request }) => {
        cookie = request.headers.get('cookie');
        return publicEvent();
      }),
    );
    const view = await loadEvent(EVENT_ID);
    expect(view?.title).toBe('Go atölyesi');
    expect(cookie).toBeNull();
    expect(cacheCalls.tags).toEqual(['event:go-atolyesi', 'club:odtu-robotik']);
  });

  it('üniversite düzenleyicide yalnız etkinlik etiketi', async () => {
    server.use(
      getGetEventMockHandler(
        publicEvent({ org: { org_id: 'u', kind: 'university', name: 'ODTÜ', slug: 'odtu' } }),
      ),
    );
    await loadEvent(EVENT_ID);
    expect(cacheCalls.tags).toEqual(['event:go-atolyesi']);
  });

  it('404 → null, kısa ömür, etiket yok', async () => {
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status: 404, code: 'not_found' }));
    expect(await loadEvent(EVENT_ID)).toBeNull();
    expect(cacheCalls.tags).toEqual([]);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('public olmayan yanıt (savunma) → null ve etiketlenmez', async () => {
    server.use(getGetEventMockHandler(publicEvent({ visibility: 'members' })));
    expect(await loadEvent(EVENT_ID)).toBeNull();
    expect(cacheCalls.tags).toEqual([]);
  });

  it('5xx hatası fırlar (önbelleğe "yok" yazılmaz)', async () => {
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status: 503, code: 'unavailable' }));
    await expect(loadEvent(EVENT_ID)).rejects.toMatchObject({ status: 503 });
  });
});

describe('etkinlik listeleri', () => {
  it('liste: sitemap etiketi + kısa ömür; imleç iletilir', async () => {
    let cursor: string | null = null;
    server.use(
      getListEventsMockHandler(({ request }) => {
        cursor = new URL(request.url).searchParams.get('cursor');
        return { items: [], next_cursor: 'c2' };
      }),
    );
    expect(await loadEventList('c1')).toEqual({ items: [], nextCursor: 'c2' });
    expect(cursor).toBe('c1');
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('geçersiz imleç (400) → null', async () => {
    server.use(problem('get', '/api/v1/events', { status: 400, code: 'bad_request' }));
    expect(await loadEventList('bozuk')).toBeNull();
  });

  it('org etkinlikleri: org_id süzgeci ve org etiketi', async () => {
    let orgIds: string[] = [];
    server.use(
      getListEventsMockHandler(({ request }) => {
        orgIds = new URL(request.url).searchParams.getAll('org_id');
        return getListEventsResponseMock({ items: [], next_cursor: undefined });
      }),
    );
    await loadOrgEvents({ orgId: CLUB_ORG_ID, kind: 'club', slug: 'odtu-robotik' });
    expect(orgIds).toEqual([CLUB_ORG_ID]);
    expect(cacheCalls.tags).toEqual(['club:odtu-robotik']);
  });
});

describe('searchEvents (WEB-069)', () => {
  const UNIVERSITY_ID = '0192f0a4-1111-7000-8000-00000000000a';
  const watchListEvents = () => {
    const seen: { query?: URLSearchParams } = {};
    server.use(
      getListEventsMockHandler(({ request }) => {
        seen.query = new URL(request.url).searchParams;
        return { items: [], next_cursor: 'c2' };
      }),
    );
    return seen;
  };

  it('süzgeçler Go parametreleri olarak gider, imleç taşınır, etiket ve ömür değişmez', async () => {
    const seen = watchListEvents();
    const page = await searchEvents(
      {
        q: 'robotik',
        category: 'workshop',
        format: 'online',
        city: 'Ankara',
        university_id: UNIVERSITY_ID,
        starts_from: '2026-11-01',
        starts_to: '2026-11-30',
      },
      'c1',
    );
    expect(page).toEqual({ items: [], nextCursor: 'c2' });
    expect(Object.fromEntries(seen.query!)).toMatchObject({
      q: 'robotik',
      category: 'workshop',
      format: 'online',
      city: 'Ankara',
      university_id: UNIVERSITY_ID,
      starts_from: '2026-11-01',
      starts_to: '2026-11-30',
      cursor: 'c1',
    });
    expect(seen.query!.has('club')).toBe(false);
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('kulüp adı org kimliklerine çevrilir', async () => {
    let clubQuery: URLSearchParams | undefined;
    server.use(
      getListClubsMockHandler(({ request }) => {
        clubQuery = new URL(request.url).searchParams;
        return {
          items: [
            { club_id: CLUB_ORG_ID, name: 'Robotik', slug: 'robotik' },
            { club_id: UNIVERSITY_ID, name: 'Robotik 2', slug: 'robotik-2' },
          ],
        } as never;
      }),
    );
    const seen = watchListEvents();
    await searchEvents({ club: 'robotik' });
    expect(clubQuery?.get('q')).toBe('robotik');
    expect(clubQuery?.get('limit')).toBe('20');
    expect(seen.query!.getAll('org_id')).toEqual([CLUB_ORG_ID, UNIVERSITY_ID]);
    expect(seen.query!.has('q')).toBe(false);
  });

  it('eşleşen kulüp yoksa boş sonuç: süzgeçsiz listeye düşmez', async () => {
    server.use(getListClubsMockHandler({ items: [] }));
    // onUnhandledRequest: 'error' — listEvents'e istek gitseydi test düşerdi.
    server.use(
      getListEventsMockHandler(() => {
        throw new Error('listEvents çağrılmamalı');
      }),
    );
    expect(await searchEvents({ club: 'olmayan' })).toEqual({ items: [] });
  });
});

describe('requirePublicEvent', () => {
  it('biçim dışı anahtar: API’ye gitmeden 404', async () => {
    // onUnhandledRequest: 'error' — istek gitseydi test düşerdi.
    expect(await digestOf(requirePublicEvent('../admin', 'tr'))).toBe(
      'NEXT_HTTP_ERROR_FALLBACK;404',
    );
  });

  it('bulunamayan etkinlik: 404', async () => {
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status: 404, code: 'not_found' }));
    expect(await digestOf(requirePublicEvent(`${EVENT_ID}-x`, 'tr'))).toBe(
      'NEXT_HTTP_ERROR_FALLBACK;404',
    );
  });

  it('anonim okumada görünmeyen etkinlik + oturum cookie’si: oturumlu görünüme geçici yönlendirme', async () => {
    incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status: 404, code: 'not_found' }));
    const digest = await digestOf(requirePublicEvent(`${EVENT_ID}-uye-toplantisi`, 'tr'));
    expect(digest).toContain('NEXT_REDIRECT');
    expect(digest).toContain(`/etkinliklerim/etkinlik/${EVENT_ID}-uye-toplantisi`);
    expect(digest).toContain('307');
  });

  it('kanonik anahtar: görünüm döner', async () => {
    server.use(getGetEventMockHandler(publicEvent()));
    const view = await requirePublicEvent(`${EVENT_ID}-go-atolyesi`, 'tr');
    expect(view.slug).toBe('go-atolyesi');
  });

  it.each([
    [EVENT_ID, 'tr', `/etkinlikler/${EVENT_ID}-go-atolyesi`],
    [`${EVENT_ID}-eski-ad`, 'en', `/en/etkinlikler/${EVENT_ID}-go-atolyesi`],
  ] as const)('%s → kanonik adrese 308 (%s)', async (key, locale, target) => {
    server.use(getGetEventMockHandler(publicEvent()));
    const digest = await digestOf(requirePublicEvent(key, locale));
    expect(digest).toContain('NEXT_REDIRECT');
    expect(digest).toContain(target);
    expect(digest).toContain('308');
  });

  it('istek Go’ya kimlikle gider (slug ile değil)', async () => {
    let path = '';
    server.use(
      http.get('*/api/v1/events/:id', ({ request }) => {
        path = new URL(request.url).pathname;
        return HttpResponse.json(publicEvent());
      }),
    );
    await requirePublicEvent(`${EVENT_ID}-go-atolyesi`, 'tr');
    expect(path).toBe(`/api/v1/events/${EVENT_ID}`);
  });
});
