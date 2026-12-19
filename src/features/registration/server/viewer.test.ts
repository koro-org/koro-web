import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetEventMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { EVENT_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));

const { loadViewerRegistration } = await import('./viewer');

beforeEach(() => {
  incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
});

describe('loadViewerRegistration (public sayfanın önbelleksiz deliği)', () => {
  it('oturum cookie’siyle ve önbelleksiz okur; yalnız my_registration döner', async () => {
    let cookie: string | null = null;
    server.use(
      getGetEventMockHandler(({ request }) => {
        cookie = request.headers.get('cookie');
        return publicEvent({ my_registration: { registration_id: 'r1', status: 'confirmed' } });
      }),
    );
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({
      signedIn: true,
      registration: { registration_id: 'r1', status: 'confirmed' },
    });
    expect(cookie).toBe('__Host-koro_session=tok');
  });

  it('401 → anonim; geçici sunucu hatası kayıt eylemini düşürmez', async () => {
    server.use(
      problem('get', `/api/v1/events/${EVENT_ID}`, { status: 401, code: 'unauthenticated' }),
    );
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({ signedIn: false });
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status: 503, code: 'unavailable' }));
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({ signedIn: true });
  });

  it.each([404, 410])('artık görünmeyen etkinlikte (%i) form açılmaz', async (status) => {
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status, code: 'not_found' }));
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({
      signedIn: true,
      closed: { key: 'eventUnavailable' },
    });
  });

  it('bekleme listesine geçildiyse dönen form güncel durumu söyler', async () => {
    server.use(
      getGetEventMockHandler(
        publicEvent({
          my_registration: undefined,
          capacity: 1,
          confirmed_count: 1,
          waitlist_enabled: true,
          registration_mode: 'manual',
          registration_opens_at: undefined,
          registration_closes_at: undefined,
          ends_at: '2099-01-01T10:00:00Z',
        }),
      ),
    );
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({
      signedIn: true,
      form: { waitlist: true, approval: true },
    });
  });

  it.each([
    [{ status: 'draft' }, { key: 'eventUnavailable' }],
    [{ registration_closes_at: '2000-01-01T10:00:00Z' }, { key: 'registrationClosed' }],
    [{ registration_opens_at: '2098-01-01T10:00:00Z' }, { key: 'registrationNotOpen' }],
    [{ ends_at: '2000-01-01T10:00:00Z' }, { key: 'ended' }],
    [{ capacity: 1, confirmed_count: 1 }, { key: 'full' }],
    [
      { status: 'cancelled', cancel_reason: 'Yağış' },
      { key: 'cancelled', reason: 'Yağış' },
    ],
  ] as const)('hesap açılırken kayıt kapanmışsa güncel nedeni verir: %j', async (over, closed) => {
    server.use(
      getGetEventMockHandler(
        publicEvent({
          my_registration: undefined,
          capacity: undefined,
          waitlist_enabled: false,
          registration_opens_at: undefined,
          registration_closes_at: undefined,
          ends_at: '2099-01-01T10:00:00Z',
          ...over,
        }),
      ),
    );
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({ signedIn: true, closed });
  });
});
