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

  it('401 → anonim; başka hata kayıt eylemini düşürmez', async () => {
    server.use(
      problem('get', `/api/v1/events/${EVENT_ID}`, { status: 401, code: 'unauthenticated' }),
    );
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({ signedIn: false });
    server.use(problem('get', `/api/v1/events/${EVENT_ID}`, { status: 503, code: 'unavailable' }));
    expect(await loadViewerRegistration(EVENT_ID)).toEqual({ signedIn: true });
  });
});
