import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetMeMockHandler,
  getGetMeResponseMock,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { MembershipDTO } from '@/lib/api/generated/model';
import { problem, server } from '@/test/msw';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  connection: async () => undefined,
}));

const { GET } = await import('./route');

const CLUB = '0192f0a4-7b1c-7d2e-8f3a-000000000001';
const COMPANY = '0192f0a4-7b1c-7d2e-8f3a-000000000002';
const UNIVERSITY = '0192f0a4-7b1c-7d2e-8f3a-000000000003';
const STRANGER = '0192f0a4-7b1c-7d2e-8f3a-000000000009';
const ID = '0192f0a4-1111-7000-8000-000000000001';

function me(memberships: MembershipDTO[], platform_roles: string[] = []) {
  return getGetMeMockHandler(getGetMeResponseMock({ memberships, platform_roles }));
}

const MEMBER_OF_ALL: MembershipDTO[] = [
  { org_id: CLUB, org_kind: 'club', role: 'club_admin' },
  { org_id: COMPANY, org_kind: 'company', role: 'company_owner' },
  { org_id: UNIVERSITY, org_kind: 'university', role: 'career_staff' },
];

/** Proxy'den gelen çözücü isteği (`/[locale]/bildirim-ac/<yol>`; dil öneksiz yolda `tr`). */
async function open(appPath: string, locale = 'tr') {
  const yol = appPath.split('/').filter(Boolean);
  const response = await GET(new Request(`http://web:3000/bildirim-ac${appPath}`), {
    params: Promise.resolve({ locale, yol }),
  });
  return response;
}

async function target(appPath: string, locale = 'tr') {
  const response = await open(appPath, locale);
  expect(response.status).toBe(307);
  return response.headers.get('location');
}

beforeEach(() => {
  incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
});

describe('org bağlantı çözücüsü (WEB-061)', () => {
  it('üyelik türüyle doğru panele: göreli Location, önbelleksiz, gövdesiz', async () => {
    let cookie: string | null = null;
    server.use(
      getGetMeMockHandler(({ request }) => {
        cookie = request.headers.get('cookie');
        return getGetMeResponseMock({ memberships: MEMBER_OF_ALL, platform_roles: [] });
      }),
    );
    const response = await open(`/orgs/${COMPANY}/orders/${ID}`);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(`/sirket/${COMPANY}/siparisler/${ID}`);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('');
    expect(cookie).toBe('__Host-koro_session=tok');
  });

  it.each([
    [`/orgs/${CLUB}`, `/kulup/${CLUB}`],
    [`/orgs/${UNIVERSITY}`, `/universite/${UNIVERSITY}`],
    [`/orgs/${COMPANY}/invoices/${ID}`, `/sirket/${COMPANY}/faturalar/${ID}`],
    [`/orgs/${CLUB}/invoices/${ID}`, `/kulup/${CLUB}/faturalar/${ID}`],
    [`/orgs/${CLUB}/payouts/${ID}`, `/kulup/${CLUB}/odemeler/hakedisler/${ID}`],
    [`/orgs/${UNIVERSITY}/offering-approvals`, `/universite/${UNIVERSITY}/teklif-onaylari`],
  ])('çoklu üyelikte yoldaki org seçilir: %s → %s', async (path, href) => {
    server.use(me(MEMBER_OF_ALL));
    expect(await target(path)).toBe(href);
  });

  it('İngilizce önek korunur (hedef ve geri dönüş)', async () => {
    server.use(me(MEMBER_OF_ALL));
    expect(await target(`/orgs/${CLUB}`, 'en')).toBe(`/en/kulup/${CLUB}`);
    expect(await target(`/orgs/${STRANGER}`, 'en')).toBe('/en/bildirimler');
  });

  it('üye olunmayan, var olmayan org ve türün panelinde karşılığı olmayan sayfa: hepsi aynı /bildirimler', async () => {
    server.use(me(MEMBER_OF_ALL));
    const outcomes = await Promise.all([
      target(`/orgs/${STRANGER}/orders/${ID}`),
      target(`/orgs/${STRANGER}`),
      // Kulübün sipariş (alıcı) sayfası yok.
      target(`/orgs/${CLUB}/orders/${ID}`),
    ]);
    expect(outcomes).toEqual(['/bildirimler', '/bildirimler', '/bildirimler']);
  });

  it('üyeliği olmayan okur da /bildirimler’e (çözüm Go’ya org sormaz)', async () => {
    const paths: string[] = [];
    server.use(me([]));
    server.events.on('request:start', ({ request }) => paths.push(new URL(request.url).pathname));
    expect(await target(`/orgs/${COMPANY}/orders/${ID}`)).toBe('/bildirimler');
    server.events.removeAllListeners();
    expect(paths).toEqual(['/api/v1/me']);
  });

  it.each([
    '/orgs/not-a-uuid',
    `/orgs/${COMPANY}/orders/${ID}/extra`,
    `/me/registrations/${ID}`,
    '/admin/platform-roles',
    `/clubs/${ID}`,
    '/https:/evil.example/x',
    `/orgs/${COMPANY}/..%2F..%2Fevil`,
    '/',
  ])('katalog dışı ya da org’suz yol Go’ya sorulmadan /bildirimler (%s)', async (path) => {
    let asked = false;
    server.use(
      getGetMeMockHandler(() => {
        asked = true;
        return getGetMeResponseMock({ memberships: MEMBER_OF_ALL });
      }),
    );
    expect(await target(path)).toBe('/bildirimler');
    expect(asked).toBe(false);
  });

  it('oturum geçersiz (401) → giriş; dönüş aynı çözücüye', async () => {
    server.use(problem('get', '/api/v1/me', { status: 401, code: 'auth.unauthenticated' }));
    const location = await target(`/orgs/${COMPANY}/orders/${ID}`);
    const url = new URL(location!, 'http://koro.invalid');
    expect(url.pathname).toBe('/giris');
    expect(url.searchParams.get('next')).toBe(`/bildirim-ac/orgs/${COMPANY}/orders/${ID}`);
    expect(await target(`/orgs/${COMPANY}`, 'en')).toBe(
      `/en/giris?next=${encodeURIComponent(`/bildirim-ac/orgs/${COMPANY}`)}`,
    );
  });

  it('Go’nun başka hatası → /bildirimler', async () => {
    server.use(problem('get', '/api/v1/me', { status: 503, code: 'unavailable' }));
    expect(await target(`/orgs/${COMPANY}`)).toBe('/bildirimler');
  });

  it('geçersiz dil parametresi varsayılan dile düşer', async () => {
    server.use(me(MEMBER_OF_ALL));
    expect(await target(`/orgs/${CLUB}`, 'xx')).toBe(`/kulup/${CLUB}`);
  });
});
