import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventCardDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

import { isOngoing, pickNextEvent } from './next-event';

/**
 * Kulüp panelinin sıradaki etkinliği (WEB-177, `kulup-panel`): seçim kuralı ve okuma. Okumalar taklit; kişisel veri yok.
 */
const fetchMine = vi.fn();

vi.mock('@/features/me/server/fetch', () => ({
  fetchMine: (...args: unknown[]) => fetchMine(...args),
}));

const { loadNextEvent } = await import('./server/overview');

const ORG = '0190a000-0000-7000-8000-00000000c001';
const NOW = new Date('2026-12-20T12:00:00Z');
const HOUR = 60 * 60 * 1000;

let n = 0;
function card(startsInHours: number, over: Partial<EventCardDTO> = {}): EventCardDTO {
  n += 1;
  const starts = new Date(NOW.getTime() + startsInHours * HOUR);
  return {
    event_id: `0190a000-0000-7000-8000-00000000e${String(n).padStart(3, '0')}`,
    title: `Etkinlik ${n}`,
    slug: `etkinlik-${n}`,
    status: 'published',
    starts_at: starts.toISOString(),
    ends_at: new Date(starts.getTime() + 2 * HOUR).toISOString(),
    display_timezone: 'Europe/Istanbul',
    category: 'technology',
    format: 'in_person',
    visibility: 'public',
    registration_mode: 'auto',
    requires_registration: true,
    shareable_by_others: true,
    targetable: true,
    org: { org_id: ORG, kind: 'club', name: 'Örnek Kulübü', slug: 'ornek' },
    ...over,
  } as EventCardDTO;
}

describe('pickNextEvent', () => {
  it('geçmişi atlar, yayındaki ilk bitmemiş etkinliği seçer; süren etkinlik de sıradakidir', () => {
    const past = card(-48);
    const ongoing = card(-1);
    const future = card(24);
    expect(pickNextEvent([past, ongoing, future], NOW)).toBe(ongoing);
    expect(isOngoing(ongoing, NOW)).toBe(true);
    expect(isOngoing(future, NOW)).toBe(false);
    expect(pickNextEvent([past, future], NOW)).toBe(future);
  });

  it('yayında olmayan etkinlik seçilmez; hiçbiri yoksa undefined', () => {
    expect(pickNextEvent([card(24, { status: 'cancelled' })], NOW)).toBeUndefined();
    expect(pickNextEvent([], NOW)).toBeUndefined();
  });
});

describe('loadNextEvent', () => {
  beforeEach(() => fetchMine.mockReset());

  it('dönem dışındaki yaklaşan etkinliği ikinci sayfada bulur; onaylı kayıt getEvent’ten', async () => {
    const future = card(24 * 40);
    fetchMine
      .mockResolvedValueOnce({ items: [card(-200), card(-100)], next_cursor: 'c2' })
      .mockResolvedValueOnce({ items: [future] })
      .mockResolvedValueOnce({ confirmed_count: 12 });
    expect(await loadNextEvent(ORG, NOW)).toEqual({
      state: 'found',
      event: future,
      confirmed: 12,
      door: false,
    });
    const urls = fetchMine.mock.calls.map((c) => new URL(String(c[0]), 'http://x'));
    expect(urls[0]!.pathname).toBe(`/api/v1/orgs/${ORG}/events`);
    expect(urls[0]!.searchParams.getAll('status')).toEqual(['published']);
    expect(urls[0]!.searchParams.get('sort')).toBe('starts_at');
    expect(urls[0]!.searchParams.get('limit')).toBe('100');
    expect(urls[1]!.searchParams.get('cursor')).toBe('c2');
    expect(urls[2]!.pathname).toBe(`/api/v1/events/${future.event_id}`);
  });

  it('yaklaşan yoksa "none"; liste okunamazsa null (yok denmez); sayı okunamazsa yalnız sayı düşer', async () => {
    fetchMine.mockResolvedValueOnce({ items: [card(-5)] });
    expect(await loadNextEvent(ORG, NOW)).toEqual({ state: 'none' });

    fetchMine.mockRejectedValueOnce(new ApiError(503, null));
    expect(await loadNextEvent(ORG, NOW)).toBeNull();

    const future = card(3);
    fetchMine
      .mockResolvedValueOnce({ items: [future] })
      .mockRejectedValueOnce(new ApiError(403, null));
    expect(await loadNextEvent(ORG, NOW)).toEqual({ state: 'found', event: future });
  });

  it('üç dolu sayfanın hepsi geçmişteyse "yok" denmez', async () => {
    fetchMine.mockResolvedValue({ items: [card(-10)], next_cursor: 'more' });
    expect(await loadNextEvent(ORG, NOW)).toBeNull();
    expect(fetchMine).toHaveBeenCalledTimes(3);
  });

  it('Go dışı hata (ör. yönlendirme) yutulmaz', async () => {
    const redirect = new Error('NEXT_REDIRECT');
    fetchMine.mockRejectedValueOnce(redirect);
    await expect(loadNextEvent(ORG, NOW)).rejects.toBe(redirect);
  });
});
