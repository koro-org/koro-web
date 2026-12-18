import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListClubsMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import type { ImportedEventDTO } from '@/lib/api/generated/model';
import { CLUB_ORG_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

const { loadEventAgenda } = await import('./agenda-data');

const UNIVERSITY_ID = '0192f0a4-1111-7000-8000-00000000000a';
const window = { to: '2026-12-15', bounded: false } as const;

/** Kart DTO'su ayrıntı DTO'sunun alt kümesi: sabit alanlı ayrıntı taklidi kart olarak da geçer. */
const koroCard = (id: string, startsAt: string) =>
  publicEvent({ event_id: id, slug: id, title: id, starts_at: startsAt }) as never;

const imported = (id: string, startsAt: string): ImportedEventDTO => ({
  id,
  kind: 'imported',
  label: 'Otomatik toplandı',
  ended: false,
  title: `Toplanan ${id}`,
  starts_at: startsAt,
  all_day: false,
  category: 'talk',
  source_url: 'https://ytu.edu.tr/e',
  source_host: 'ytu.edu.tr',
  source_kind: 'web',
  source_handle: 'ytu.edu.tr',
  first_seen_at: '2026-11-20T09:00:00Z',
  university_id: UNIVERSITY_ID,
});

/** Her isteğin sorgusunu sırayla kaydeder; `respond` istek sırasına göre yanıt verir. */
function watch<T>(
  handler: (fn: (info: { request: Request }) => T) => never,
  respond: (query: URLSearchParams, n: number) => T,
) {
  const seen: URLSearchParams[] = [];
  server.use(
    handler(({ request }) => {
      const query = new URL(request.url).searchParams;
      seen.push(query);
      return respond(query, seen.length - 1);
    }),
  );
  return seen;
}

beforeEach(resetCacheCalls);

describe('loadEventAgenda (WEB-098)', () => {
  it('Koro ve toplanan etkinlikler aynı pencerede okunur, kartlara eşlenip başlangıca göre birleşir', async () => {
    const koro = watch(getListEventsMockHandler as never, (q) =>
      q.get('limit') === '1'
        ? { items: [] }
        : { items: [koroCard('b', '2026-12-04T10:00:00Z')], next_cursor: undefined },
    );
    const other = watch(getListImportedEventsMockHandler as never, (q) =>
      q.get('limit') === '1' ? { items: [] } : { items: [imported('x', '2026-12-03T10:00:00Z')] },
    );
    const agenda = await loadEventAgenda({ university_id: UNIVERSITY_ID }, window);
    expect(agenda?.events.map((e) => `${e.kind}:${e.title}`)).toEqual([
      'imported:Toplanan x',
      'koro:b',
    ]);
    expect(agenda?.hasMore).toBe(false);
    // Pencere: alt sınır yok (sürmekte olanlar), üst sınır gün (Koro) / ertesi günün başı (toplanan).
    expect(Object.fromEntries(koro[0]!)).toEqual({
      university_id: UNIVERSITY_ID,
      starts_to: '2026-12-15',
      limit: '100',
    });
    expect(Object.fromEntries(other[0]!)).toEqual({
      university_id: UNIVERSITY_ID,
      to: '2026-12-16T00:00:00+03:00',
      limit: '100',
    });
    // Devam yoklaması: pencerenin ertesi gününden tek kayıt.
    expect(koro[1]!.get('starts_from')).toBe('2026-12-16');
    expect(koro[1]!.get('limit')).toBe('1');
    expect(other[1]!.get('from')).toBe('2026-12-16T00:00:00+03:00');
    expect(cacheCalls.life).toContain('minutes');
  });

  it('sayfalar imleçle toplanır; pencerenin ardında kayıt varsa devam var', async () => {
    const koro = watch(getListEventsMockHandler as never, (q, n) => {
      if (q.get('limit') === '1') return { items: [koroCard('z', '2026-12-20T10:00:00Z')] };
      return n === 0
        ? { items: [koroCard('a', '2026-12-02T10:00:00Z')], next_cursor: 'c2' }
        : { items: [koroCard('b', '2026-12-03T10:00:00Z')] };
    });
    server.use(getListImportedEventsMockHandler({ items: [] }));
    const agenda = await loadEventAgenda({}, window);
    expect(agenda?.events.map((e) => e.id)).toEqual(['a', 'b']);
    expect(koro[1]!.get('cursor')).toBe('c2');
    expect(agenda?.hasMore).toBe(true);
  });

  it('pencere kullanıcının bitişine dayandıysa yoklama yok; açıkça istenmezse de yok', async () => {
    const koro = watch(getListEventsMockHandler as never, () => ({ items: [] }));
    server.use(getListImportedEventsMockHandler({ items: [] }));
    await loadEventAgenda(
      { starts_from: '2026-12-05', starts_to: '2026-12-06' },
      { from: '2026-12-05', to: '2026-12-06', bounded: true },
    );
    await loadEventAgenda({}, window, { probe: false });
    expect(koro.map((q) => q.get('limit'))).toEqual(['100', '100']);
    expect(koro[0]!.get('starts_from')).toBe('2026-12-05');
  });

  it('arama, kategori gibi toplanan etkinliğin bilmediği filtrede yalnız Koro okunur', async () => {
    const koro = watch(getListEventsMockHandler as never, () => ({ items: [] }));
    server.use(
      getListImportedEventsMockHandler(() => {
        throw new Error('listImportedEvents çağrılmamalı');
      }),
    );
    expect(
      await loadEventAgenda({ q: 'robotik', category: 'workshop', format: 'online' }, window),
    ).toEqual({ events: [], hasMore: false });
    expect(Object.fromEntries(koro[0]!)).toMatchObject({
      q: 'robotik',
      category: 'workshop',
      format: 'online',
    });
  });

  it('toplanan etkinlik ucu hata verirse liste Koro etkinlikleriyle açılır', async () => {
    server.use(
      getListEventsMockHandler({ items: [koroCard('a', '2026-12-02T10:00:00Z')] }),
      problem('get', '/api/v1/imported-events', { status: 503, code: 'unavailable' }),
    );
    const agenda = await loadEventAgenda({}, window, { probe: false });
    expect(agenda?.events.map((e) => e.id)).toEqual(['a']);
  });

  it('Koro listesi 4xx ise null (sayfa 404)', async () => {
    server.use(
      problem('get', '/api/v1/events', { status: 422, code: 'validation_failed' }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    expect(await loadEventAgenda({}, window)).toBeNull();
  });

  it('kulüp adı org kimliklerine çevrilir; eşleşen kulüp yoksa Koro ucuna gidilmez', async () => {
    server.use(
      getListClubsMockHandler(({ request }) =>
        new URL(request.url).searchParams.get('q') === 'robotik'
          ? ({ items: [{ club_id: CLUB_ORG_ID, name: 'Robotik', slug: 'robotik' }] } as never)
          : { items: [] },
      ),
    );
    const koro = watch(getListEventsMockHandler as never, () => ({ items: [] }));
    await loadEventAgenda({ club: 'robotik' }, window, { probe: false });
    expect(koro[0]!.getAll('org_id')).toEqual([CLUB_ORG_ID]);
    expect(koro[0]!.has('club')).toBe(false);

    server.use(
      getListEventsMockHandler(() => {
        throw new Error('listEvents çağrılmamalı');
      }),
    );
    expect(await loadEventAgenda({ club: 'olmayan' }, window)).toEqual({
      events: [],
      hasMore: false,
    });
  });
});
