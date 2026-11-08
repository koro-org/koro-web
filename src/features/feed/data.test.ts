import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetPostMockHandler } from '@/lib/api/generated/endpoints/feed/feed.msw';
import { CLUB_ORG_ID, POST_ID, publicPost } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, digestOf, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));

const { loadOrgPosts, loadPublicPost } = await import('./data');
const { loadViewerPost } = await import('./viewer');
const { requirePublicPost } = await import('./resolve');
const { postExcerpt, postJsonLd, postTitle } = await import('./seo');

const SESSION = '__Host-koro_session=tok';

beforeEach(() => {
  resetCacheCalls();
  incoming.headers = new Headers();
});

describe('loadPublicPost', () => {
  it('cookie’siz okur; gönderi + yayınlayan kuruluş etiketiyle kısa ömürlü önbellekler (BE-149)', async () => {
    incoming.headers = new Headers({ cookie: SESSION });
    let cookie: string | null = 'unset';
    server.use(
      getGetPostMockHandler(({ request }) => {
        cookie = request.headers.get('cookie');
        return publicPost();
      }),
    );
    expect((await loadPublicPost(POST_ID))?.title).toBe('Bahar şenliği başvuruları açıldı');
    expect(cookie).toBeNull();
    expect(cacheCalls.tags).toEqual([`post:${POST_ID}`, 'club:odtu-robotik']);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('şirket gönderisi şirket etiketini taşır', async () => {
    server.use(
      getGetPostMockHandler(() =>
        publicPost({ author: { ...publicPost().author, kind: 'company', slug: 'acme' } }),
      ),
    );
    await loadPublicPost(POST_ID);
    expect(cacheCalls.tags).toEqual([`post:${POST_ID}`, 'company:acme']);
  });

  it('görünmeyen ya da olmayan gönderi: null; yalnız gönderi etiketi (yayınlanınca düşer)', async () => {
    server.use(problem('get', `/api/v1/posts/${POST_ID}`, { status: 404, code: 'not_found' }));
    expect(await loadPublicPost(POST_ID)).toBeNull();
    expect(cacheCalls.tags).toEqual([`post:${POST_ID}`]);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('sunucu hatası önbelleğe etiketlenmeden fırlar', async () => {
    server.use(problem('get', `/api/v1/posts/${POST_ID}`, { status: 503, code: 'unavailable' }));
    await expect(loadPublicPost(POST_ID)).rejects.toThrow();
    expect(cacheCalls.tags).toEqual([]);
  });
});

const CLUB = { orgId: CLUB_ORG_ID, kind: 'club', slug: 'odtu-robotik' };

describe('loadOrgPosts', () => {
  it('org kimliği, sayfa boyu ve imleçle cookie’siz okur; kuruluş etiketiyle önbellekler', async () => {
    incoming.headers = new Headers({ cookie: SESSION });
    let url: URL | undefined;
    let cookie: string | null = 'unset';
    server.use(
      http.get('*/api/v1/posts', ({ request }) => {
        url = new URL(request.url);
        cookie = request.headers.get('cookie');
        return HttpResponse.json({ items: [publicPost()], next_cursor: 'c2' });
      }),
    );
    const page = await loadOrgPosts(CLUB, { limit: 5, cursor: 'c1' });
    expect(page?.items.map((p) => p.post_id)).toEqual([POST_ID]);
    expect(page?.nextCursor).toBe('c2');
    expect(url?.searchParams.get('org_id')).toBe(CLUB_ORG_ID);
    expect(url?.searchParams.get('limit')).toBe('5');
    expect(url?.searchParams.get('cursor')).toBe('c1');
    expect(cookie).toBeNull();
    expect(cacheCalls.tags).toEqual(['club:odtu-robotik']);
    expect(cacheCalls.life).toEqual(['minutes']);
  });

  it('şirket listesi şirket etiketini taşır', async () => {
    server.use(http.get('*/api/v1/posts', () => HttpResponse.json({ items: [], next_cursor: '' })));
    await loadOrgPosts({ orgId: CLUB_ORG_ID, kind: 'company', slug: 'acme' });
    expect(cacheCalls.tags).toEqual(['company:acme']);
  });

  it('tür süzgeci (WEB-084): kanonik küme tekrarlanan kind parametresi olarak gider, etiket aynı', async () => {
    let kinds: string[] = [];
    server.use(
      http.get('*/api/v1/posts', ({ request }) => {
        kinds = new URL(request.url).searchParams.getAll('kind');
        return HttpResponse.json({ items: [], next_cursor: '' });
      }),
    );
    await loadOrgPosts(CLUB, { kinds: ['text', 'image'] });
    expect(kinds).toEqual(['text', 'image']);
    expect(cacheCalls.tags).toEqual(['club:odtu-robotik']);
    await loadOrgPosts(CLUB);
    expect(kinds).toEqual([]);
  });

  it('son sayfa: imleç yok', async () => {
    server.use(http.get('*/api/v1/posts', () => HttpResponse.json({ items: [], next_cursor: '' })));
    expect(await loadOrgPosts(CLUB)).toEqual({ items: [], nextCursor: undefined });
  });

  it.each([400, 422])('geçersiz imleç (%s): null', async (status) => {
    server.use(problem('get', '/api/v1/posts', { status, code: 'validation_failed' }));
    expect(await loadOrgPosts(CLUB, { cursor: 'bozuk' })).toBeNull();
  });
});

describe('loadViewerPost', () => {
  it('oturumla okur, yalnız viewer döner', async () => {
    incoming.headers = new Headers({ cookie: SESSION });
    let cookie: string | null = null;
    server.use(
      getGetPostMockHandler(({ request }) => {
        cookie = request.headers.get('cookie');
        return publicPost({ viewer: { liked: true, saved: false, following_author: true } });
      }),
    );
    expect(await loadViewerPost(POST_ID)).toEqual({
      signedIn: true,
      viewer: { liked: true, saved: false, following_author: true },
    });
    expect(cookie).toBe(SESSION);
  });

  it('401: anonim; başka hata: oturumlu, durum bilinmez', async () => {
    server.use(
      problem('get', `/api/v1/posts/${POST_ID}`, { status: 401, code: 'unauthenticated' }),
    );
    expect(await loadViewerPost(POST_ID)).toEqual({ signedIn: false });
    server.use(problem('get', `/api/v1/posts/${POST_ID}`, { status: 503, code: 'unavailable' }));
    expect(await loadViewerPost(POST_ID)).toEqual({ signedIn: true });
  });
});

describe('requirePublicPost', () => {
  it('biçim dışı kimlik: API’ye gitmeden 404', async () => {
    for (const id of ['../admin', 'abc', POST_ID.toUpperCase()]) {
      expect(await digestOf(requirePublicPost(id, 'tr'))).toBe('NEXT_HTTP_ERROR_FALLBACK;404');
    }
  });

  it('anonim okumada görünmeyen gönderi, cookie yok: gerçek 404', async () => {
    server.use(problem('get', `/api/v1/posts/${POST_ID}`, { status: 404, code: 'not_found' }));
    expect(await digestOf(requirePublicPost(POST_ID, 'tr'))).toBe('NEXT_HTTP_ERROR_FALLBACK;404');
  });

  it('anonim okumada görünmeyen gönderi + oturum cookie’si: oturumlu görünüme geçici yönlendirme', async () => {
    incoming.headers = new Headers({ cookie: SESSION });
    server.use(problem('get', `/api/v1/posts/${POST_ID}`, { status: 404, code: 'not_found' }));
    const digest = await digestOf(requirePublicPost(POST_ID, 'en'));
    expect(digest).toContain('NEXT_REDIRECT');
    expect(digest).toContain(`/en/duyurular/gonderi/${POST_ID}`);
    expect(digest).toContain('307');
  });

  it('public gönderi: gövde döner (cookie olsa da anonim okumadan)', async () => {
    incoming.headers = new Headers({ cookie: SESSION });
    server.use(getGetPostMockHandler(publicPost()));
    expect((await requirePublicPost(POST_ID, 'tr')).post_id).toBe(POST_ID);
  });
});

describe('gönderi SEO yardımcıları', () => {
  it('başlık yoksa yazan kuruluş; özet gövdenin düz metni', () => {
    expect(postTitle(publicPost({ title: undefined }))).toBe('ODTÜ Robotik');
    expect(postExcerpt(publicPost())).toBe('Stant için son gün cuma.');
    expect(postExcerpt(publicPost({ body_json: undefined }))).toBeUndefined();
  });

  it('JSON-LD: SocialMediaPosting, görsel ve imzalı adres yok', () => {
    const data = postJsonLd(
      publicPost(),
      'https://koro.example/gonderiler/x',
      'https://koro.example/k',
    );
    expect(data).toMatchObject({
      '@type': 'SocialMediaPosting',
      headline: 'Bahar şenliği başvuruları açıldı',
      datePublished: '2027-03-01T09:00:00Z',
      author: { '@type': 'Organization', name: 'ODTÜ Robotik', url: 'https://koro.example/k' },
    });
    expect(JSON.stringify(data)).not.toMatch(/image|X-Amz/);
  });
});
