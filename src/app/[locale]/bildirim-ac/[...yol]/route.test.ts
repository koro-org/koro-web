import { HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetMeMockHandler,
  getGetMeResponseMock,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import {
  getGetOrgMockHandler,
  getGetOrgResponseMock,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import type { MembershipDTO } from '@/lib/api/generated/model';
import { problem, server } from '@/test/msw';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  connection: async () => undefined,
}));

const { GET } = await import('./route');
const { GET: checkSession } = await import('../../oturum-denetimi/route');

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

  it('çerezsiz istekte 401 → doğrudan giriş; dönüş aynı çözücüye', async () => {
    incoming.headers = new Headers();
    server.use(problem('get', '/api/v1/me', { status: 401, code: 'auth.unauthenticated' }));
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

describe('401 alan bağlantı önce oturum denetiminden geçer (WEB-215)', () => {
  const PATH = `/orgs/${COMPANY}/orders/${ID}`;
  const LOGIN = `giris?next=${encodeURIComponent(`/bildirim-ac${PATH}`)}`;
  const session = (value: string) => {
    incoming.headers = new Headers({ cookie: `__Host-koro_session=${value}` });
  };

  /** Go: yalnız `alive` çerezinin oturumu açık; kaç kez sorulduğu sayılır. */
  function go(alive: string | null, memberships = MEMBER_OF_ALL, roles: string[] = []) {
    const asked: string[] = [];
    server.use(
      getGetMeMockHandler(({ request }) => {
        const cookie = request.headers.get('cookie')!;
        asked.push(cookie);
        if (cookie !== `__Host-koro_session=${alive}`) {
          throw HttpResponse.json({ code: 'unauthenticated', status: 401 }, { status: 401 });
        }
        return getGetMeResponseMock({ memberships, platform_roles: roles });
      }),
    );
    return asked;
  }

  /** Tarayıcı denetim adresini açar; `Location` döner. */
  async function check(href: string, locale = 'tr') {
    expect(new URL(href, 'http://x').pathname).toBe(
      locale === 'tr' ? '/oturum-denetimi' : `/${locale}/oturum-denetimi`,
    );
    const response = await checkSession(new Request(new URL(href, 'http://web:3000')), {
      params: Promise.resolve({ locale }),
    });
    expect(response.status).toBe(307);
    return response.headers.get('location');
  }

  it.each([
    ['tr', ''],
    ['en', '/en'],
  ])('çerez yenilendiyse aynı bağlantıya dönülür, bildirimin sayfası açılır (%s)', async (l, p) => {
    go('yeni');
    session('eski');
    const href = (await target(PATH, l))!;
    session('yeni');
    expect(await check(href, l)).toBe(`${p}/bildirim-ac${PATH}`);
    expect(await target(PATH, l)).toBe(`${p}/sirket/${COMPANY}/siparisler/${ID}`);
  });

  it.each([
    ['tr', '/'],
    ['en', '/en/'],
  ])('oturum kapalıysa giriş, dönüşte aynı bağlantı (%s)', async (l, p) => {
    const asked = go(null);
    session('eski');
    expect(await check((await target(PATH, l))!, l)).toBe(`${p}${LOGIN}`);
    expect(asked).toHaveLength(1);
  });

  it('döngü yok: yeni çerez de 401 alırsa giriş, bağlantı yine korunur', async () => {
    go('yeni');
    session('eski');
    const first = (await target(PATH))!;
    session('yeni');
    expect(await check(first)).toBe(`/bildirim-ac${PATH}`);
    go(null);
    expect(await check((await target(PATH))!)).toBe(`/${LOGIN}`);
  });

  it('platform ekibinde kuruluş okuması 401 alırsa da bağlantı kaybolmaz', async () => {
    go('eski', [], ['platform_admin']);
    server.use(problem('get', '/api/v1/orgs/:orgId', { status: 401, code: 'unauthenticated' }));
    session('eski');
    const href = (await target(`/orgs/${STRANGER}`))!;
    go('yeni', [], ['platform_admin']);
    session('yeni');
    expect(await check(href)).toBe(`/bildirim-ac/orgs/${STRANGER}`);
  });

  it('adresteki sorgu ya da başlık hedefi değiştiremez: dönüş yalnız çözücüye', async () => {
    go(null);
    incoming.headers = new Headers({
      cookie: '__Host-koro_session=eski',
      'x-koro-page-path': 'https://evil.example/bildirim-ac/x',
    });
    const href = new URL((await target(PATH))!, 'http://x');
    expect(href.searchParams.get('next')).toBe(`/bildirim-ac${PATH}`);
    for (const next of [
      'https://evil.example/bildirim-ac/x',
      '//evil.example/bildirim-ac/x',
      '/bildirim-ac/../ayarlar',
      '/bildirim-acik',
    ]) {
      href.searchParams.set('next', next);
      expect(await check(`${href.pathname}${href.search}`)).toBe('/giris');
    }
  });
});

describe('platform ekibi: üye olunmayan org → yönetim karşılığı (WEB-065)', () => {
  /** `getOrg` taklidi: yoldaki org'u verilen türle döndürür; her çağrının org kimliği kaydedilir. */
  function org(kind: 'club' | 'company' | 'university' | 'ngo', asked: string[] = []) {
    return getGetOrgMockHandler(({ params }) => {
      asked.push(String(params.orgId));
      return getGetOrgResponseMock({
        org_id: String(params.orgId),
        kind,
        status: 'pending_review',
      });
    });
  }

  it.each([
    ['company', `/orgs/${STRANGER}/orders/${ID}`, `/admin/finans/siparisler/${ID}`],
    [
      'company',
      `/orgs/${STRANGER}/orders/${ID}/payment-instructions`,
      `/admin/finans/siparisler/${ID}`,
    ],
    ['club', `/orgs/${STRANGER}`, `/admin/kuruluslar/${STRANGER}`],
    ['club', `/orgs/${STRANGER}/payouts/${ID}`, `/admin/finans/hakedisler/${ID}`],
    ['university', `/orgs/${STRANGER}/sales`, `/admin/finans/kuruluslar/${STRANGER}`],
    [
      'club',
      `/orgs/${STRANGER}/payees/${ID}`,
      `/admin/finans/kuruluslar/${STRANGER}/alacaklilar/${ID}`,
    ],
    ['company', `/orgs/${STRANGER}/invoices/${ID}`, '/admin/finans/faturalar'],
    ['club', `/orgs/${STRANGER}/legal-parties/${ID}`, `/admin/finans/yasal-taraflar/${ID}`],
    ['company', `/orgs/${STRANGER}/refund-requests/${ID}`, `/admin/finans/iade-talepleri/${ID}`],
    ['club', `/orgs/${STRANGER}/offerings`, '/admin/katalog/teklifler'],
    // Kişisel veri ekranı / yönetimde ayrı ekran yok → kuruluşun yönetim sayfası.
    ['club', `/orgs/${STRANGER}/events/${ID}/registrations/${ID}`, `/admin/kuruluslar/${STRANGER}`],
    ['company', `/orgs/${STRANGER}/conversations/${ID}`, `/admin/kuruluslar/${STRANGER}`],
    // Türün panelinde karşılığı yok (kulübün alıcı siparişi) ya da paneli olmayan tür.
    ['club', `/orgs/${STRANGER}/orders/${ID}`, `/admin/kuruluslar/${STRANGER}`],
    ['ngo', `/orgs/${STRANGER}/sales`, `/admin/kuruluslar/${STRANGER}`],
  ] as const)('platform yöneticisi, %s: %s → %s', async (kind, path, href) => {
    const asked: string[] = [];
    server.use(me([], ['platform_admin']), org(kind, asked));
    expect(await target(path)).toBe(href);
    expect(asked).toEqual([STRANGER]);
  });

  it('ekranın gezinme rolü yoksa kuruluşun yönetim sayfası (destek: sipariş var, hakediş yok)', async () => {
    server.use(me([], ['support']), org('club'));
    expect(await target(`/orgs/${STRANGER}/payouts/${ID}`)).toBe(`/admin/kuruluslar/${STRANGER}`);
    server.use(me([], ['support']), org('company'));
    expect(await target(`/orgs/${STRANGER}/orders/${ID}`)).toBe(`/admin/finans/siparisler/${ID}`);
  });

  it('İngilizce önek korunur', async () => {
    server.use(me([], ['platform_admin']), org('club'));
    expect(await target(`/orgs/${STRANGER}`, 'en')).toBe(`/en/admin/kuruluslar/${STRANGER}`);
  });

  it('üyelik önce gelir: platform yöneticisi üyesi olduğu org’da panele, getOrg sorulmaz', async () => {
    const asked: string[] = [];
    server.use(me(MEMBER_OF_ALL, ['platform_admin']), org('company', asked));
    expect(await target(`/orgs/${COMPANY}/orders/${ID}`)).toBe(
      `/sirket/${COMPANY}/siparisler/${ID}`,
    );
    // Üye ama türün panelinde karşılık yok: eskisi gibi /bildirimler, yönetime düşmez.
    expect(await target(`/orgs/${CLUB}/orders/${ID}`)).toBe('/bildirimler');
    expect(asked).toEqual([]);
  });

  it.each([
    ['rolsüz', []],
    [
      'kuruluş ekranı ipucu olmayan rol (finans, DPO, talent)',
      ['finance_admin', 'dpo', 'talent_auditor'],
    ],
  ])('%s okur: davranış ve var/yok gizliliği aynı, Go’ya yalnız /me sorulur', async (_, roles) => {
    const paths: string[] = [];
    server.use(me(MEMBER_OF_ALL, roles), org('company'));
    server.events.on('request:start', ({ request }) => paths.push(new URL(request.url).pathname));
    const outcomes = await Promise.all([
      target(`/orgs/${STRANGER}/orders/${ID}`),
      target(`/orgs/${STRANGER}`),
    ]);
    server.events.removeAllListeners();
    expect(outcomes).toEqual(['/bildirimler', '/bildirimler']);
    expect(paths).toEqual(['/api/v1/me', '/api/v1/me']);
  });

  it.each([404, 403, 503])('yönetimin org okuması %i → /bildirimler', async (status) => {
    server.use(
      me([], ['platform_admin']),
      problem('get', '/api/v1/orgs/:orgId', { status, code: 'orgs.not_found' }),
    );
    expect(await target(`/orgs/${STRANGER}/orders/${ID}`)).toBe('/bildirimler');
  });

  it('katalog dışı yol platform yöneticisinde de Go’ya sorulmaz', async () => {
    let asked = false;
    server.use(
      me([], ['platform_admin']),
      getGetOrgMockHandler(() => {
        asked = true;
        return getGetOrgResponseMock();
      }),
    );
    expect(await target(`/orgs/${STRANGER}/orders/${ID}/extra`)).toBe('/bildirimler');
    expect(asked).toBe(false);
  });
});
