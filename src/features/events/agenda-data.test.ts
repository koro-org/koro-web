import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListClubsMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import type { ImportedEventDTO } from '@/lib/api/generated/model';
import { CLUB_ORG_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';

import { agendaWindow } from './agenda';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

const { loadEventAgenda } = await import('./agenda-data');

const UNIVERSITY_ID = '0192f0a4-1111-7000-8000-00000000000a';
const NOW = Date.parse('2026-12-02T09:00:00Z');
const window = { now: NOW, to: '2026-12-15', bounded: false } as const;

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
    // Koro'da iki sınır da yok (bitmemişler), toplananda yalnız üst sınır.
    expect(Object.fromEntries(koro[0]!)).toEqual({
      university_id: UNIVERSITY_ID,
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

  it('gece sürmekte olanlar korunur, bitiş anı dahil geçmiş düşer, gün aşımında başka sayfa indirilmez', async () => {
    const koro = watch(getListEventsMockHandler as never, () => ({
      items: [
        publicEvent({
          event_id: 'eski',
          starts_at: '2026-11-28T12:00:00Z',
          ends_at: '2026-11-28T13:00:00Z',
        }),
        publicEvent({
          event_id: 'gece',
          starts_at: '2026-12-01T20:00:00Z',
          ends_at: '2026-12-02T09:00:01Z',
        }),
        publicEvent({
          event_id: 'bitti',
          starts_at: '2026-12-02T07:00:00Z',
          ends_at: '2026-12-02T09:00:00Z',
        }),
        koroCard('son', '2026-12-02T20:59:59.999Z'),
        koroCard('yarin', '2026-12-02T21:00:00Z'),
      ],
      next_cursor: 'gereksiz',
    }));
    const other = watch(getListImportedEventsMockHandler as never, () => ({
      items: [
        { ...imported('uzun', '2026-12-01T18:00:00Z'), ends_at: '2026-12-02T11:00:00Z' },
        imported('bitti', '2026-12-02T09:00:00Z'),
      ],
    }));
    const agenda = await loadEventAgenda(
      { starts_from: '2026-12-02', starts_to: '2026-12-02' },
      { now: NOW, to: '2026-12-02', bounded: true },
    );
    expect(agenda?.events.map((event) => event.id)).toEqual(['uzun', 'gece', 'son']);
    expect(agenda?.hasMore).toBe(false);
    expect(koro.map((q) => Object.fromEntries(q))).toEqual([{ limit: '100' }]);
    expect(other.map((q) => Object.fromEntries(q))).toEqual([
      { limit: '100', to: '2026-12-03T00:00:00+03:00' },
    ]);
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

  it('sonraki pencerede okul ve devam edenler kalır, bitenler geri gelmez, sorgular sınırlıdır', async () => {
    const lastDay = koroCard('son', '2026-12-15T20:59:59Z');
    const next = koroCard('yeni', '2026-12-15T21:00:00Z');
    const seen = watch(getListEventsMockHandler as never, (query) => {
      if (query.get('limit') === '1') {
        return { items: query.get('starts_from') === '2026-12-16' ? [next] : [] };
      }
      return {
        items: [
          publicEvent({
            event_id: 'bitti',
            starts_at: '2026-11-28T15:00:00Z',
            ends_at: '2026-11-28T16:00:00Z',
          }),
          koroCard('dun', '2026-12-01T20:30:00Z'),
          lastDay,
          next,
        ],
      };
    });
    const filters = { university_id: UNIVERSITY_ID, category: 'workshop' as const };
    const first = await loadEventAgenda(filters, agendaWindow({}, 1, NOW));
    const second = await loadEventAgenda(filters, agendaWindow({}, 2, NOW));
    expect(first?.events.map((event) => event.id)).toEqual(['dun', 'son']);
    expect(first?.hasMore).toBe(true);
    expect(second?.events.map((event) => event.id)).toEqual(['dun', 'son', 'yeni']);
    expect(second?.hasMore).toBe(false);
    expect(seen.every((q) => q.get('university_id') === UNIVERSITY_ID)).toBe(true);
    expect(seen.map((q) => q.get('limit'))).toEqual(['100', '1', '100', '1']);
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
    ).toEqual({ events: [], hasMore: false, imported: 'excluded' });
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
      imported: 'excluded',
    });
  });
});

describe('toplanan etkinliklerin kapsamı (WEB-181, R-008 E5)', () => {
  it('üniversite ve tarih süzgecinde toplananlar okunur: included (boş olsa da)', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    const agenda = await loadEventAgenda(
      { university_id: UNIVERSITY_ID, starts_from: '2026-12-03', starts_to: '2026-12-03' },
      window,
      { probe: false },
    );
    expect(agenda?.imported).toBe('included');
  });

  it.each([
    ['arama', { q: 'robotik' }],
    ['kategori', { category: 'workshop' as const }],
    ['biçim', { format: 'online' as const }],
    ['şehir', { city: 'Ankara' }],
  ])('%s süzgecinde toplananlar sorulmaz: excluded', async (_name, filters) => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler(() => {
        throw new Error('listImportedEvents çağrılmamalı');
      }),
    );
    const agenda = await loadEventAgenda({ university_id: UNIVERSITY_ID, ...filters }, window, {
      probe: false,
    });
    expect(agenda?.imported).toBe('excluded');
  });

  it('toplanan uç 5xx verirse liste Koro etkinlikleriyle açılır ve failed bildirilir', async () => {
    server.use(
      getListEventsMockHandler({ items: [koroCard('a', '2026-12-02T10:00:00Z')] }),
      problem('get', '/api/v1/imported-events', { status: 503, code: 'unavailable' }),
    );
    const agenda = await loadEventAgenda({}, window);
    expect(agenda?.events.map((e) => e.id)).toEqual(['a']);
    expect(agenda?.imported).toBe('failed');
  });
});
