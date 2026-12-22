import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventDTO, HomeSummary } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

import { isOngoing } from './next-event';

/**
 * Kulüp panelinin sıradaki etkinliği (WEB-177, WEB-202): seçimi ve kayıt sayısını Go'nun özeti verir, ayrıntı `getEvent`.
 */
const fetchMine = vi.fn();

vi.mock('@/features/me/server/fetch', () => ({
  fetchMine: (...args: unknown[]) => fetchMine(...args),
}));

const { loadNextEvent } = await import('./server/overview');

const NOW = new Date('2026-12-20T12:00:00Z');
const next = {
  event_id: '0190a000-0000-7000-8000-00000000e001',
  title: 'Tanışma',
  starts_at: '2026-12-21T15:00:00Z',
  ends_at: '2026-12-21T17:00:00Z',
  registered: 12,
};
const summary = (over: Partial<HomeSummary> = {}) => ({ metrics: [], next_event: next, ...over });
const details = (over: Partial<EventDTO> = {}) =>
  ({
    ...next,
    display_timezone: 'Europe/Berlin',
    requires_registration: true,
    capacity: 40,
    checkin_enabled: true,
    // Özetinkiyle ayrışsa da kullanılmaz: hassas etkinlikte platform personeline sayı buradan sızardı (BE-295).
    confirmed_count: 99,
    ...over,
  }) as EventDTO;

describe('isOngoing', () => {
  it('başladı ve bitmedi', () => {
    expect(isOngoing(next, NOW)).toBe(false);
    expect(isOngoing(next, new Date('2026-12-21T16:00:00Z'))).toBe(true);
    expect(isOngoing(next, new Date('2026-12-21T17:00:00Z'))).toBe(false);
  });
});

describe('loadNextEvent', () => {
  beforeEach(() => fetchMine.mockReset());

  it('etkinlik ve sayı özetten; kontenjan, saat dilimi ve kapı getEvent’ten; liste okunmaz', async () => {
    fetchMine.mockResolvedValueOnce(details());
    expect(await loadNextEvent(summary(), NOW)).toEqual({
      state: 'found',
      event: next,
      details: {
        timeZone: 'Europe/Berlin',
        requiresRegistration: true,
        capacity: 40,
        door: false,
      },
    });
    expect(fetchMine.mock.calls.map((c) => c[0])).toEqual([`/api/v1/events/${next.event_id}`]);

    fetchMine.mockResolvedValueOnce(details());
    expect(await loadNextEvent(summary(), new Date('2026-12-21T14:30:00Z'))).toMatchObject({
      details: { door: true },
    });
  });

  it('özet sayıları verip etkinlik vermiyorsa yok; sayıları da vermiyorsa "yok" denmez', async () => {
    expect(await loadNextEvent(summary({ next_event: undefined }), NOW)).toEqual({
      state: 'none',
    });
    expect(
      await loadNextEvent(summary({ next_event: undefined, metrics: undefined }), NOW),
    ).toBeNull();
    expect(fetchMine).not.toHaveBeenCalled();
  });

  it('ayrıntı okunamazsa etkinlik kalır; Go dışı hata yutulmaz', async () => {
    fetchMine.mockRejectedValueOnce(new ApiError(403, null));
    expect(await loadNextEvent(summary(), NOW)).toEqual({ state: 'found', event: next });
    const redirect = new Error('NEXT_REDIRECT');
    fetchMine.mockRejectedValueOnce(redirect);
    await expect(loadNextEvent(summary(), NOW)).rejects.toBe(redirect);
  });
});
