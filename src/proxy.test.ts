import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { DOCUMENT_RENDER_MARK } from './lib/html-limited-bots';
import { SESSION_COOKIE } from './lib/session';
import { config, proxy, splitLocale } from './proxy';

function get(path: string, cookie?: string) {
  return new NextRequest(new URL(path, 'https://koro.example'), {
    headers: cookie ? { cookie } : {},
  });
}

describe('splitLocale', () => {
  it.each([
    ['/en/panel', { prefix: '/en', path: '/panel' }],
    ['/tr/panel', { prefix: '', path: '/panel' }],
    ['/panel', { prefix: '', path: '/panel' }],
    ['/en', { prefix: '/en', path: '/' }],
    ['/english', { prefix: '', path: '/english' }],
  ])('%s', (input, expected) => expect(splitLocale(input)).toEqual(expected));
});

describe('proxy', () => {
  it('oturum cookie’si yoksa korumalı sayfadan girişe yönlendirir (dönüş yolu ile)', () => {
    const res = proxy(get('/panel?tab=1'));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.pathname).toBe('/giris');
    expect(loc.searchParams.get('next')).toBe('/panel?tab=1');
  });

  it('İngilizce önekini korur', () => {
    const res = proxy(get('/en/kulup/ayarlar'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/en/giris');
  });

  it('cookie varsa geçirir (doğrulama Go’da) ve nonce’lu CSP ekler', () => {
    const res = proxy(get('/panel', `${SESSION_COOKIE}=tok`));
    expect(res.headers.get('location')).toBeNull();
    const csp = res.headers.get('content-security-policy');
    expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    // nonce, Next render’ına istek başlığıyla gider
    expect(res.headers.get('x-middleware-request-content-security-policy')).toBe(csp);
  });

  it('sayfanın dil öneksiz adresini istek başlığına yazar, istemcininkini ezer (WEB-208)', () => {
    const request = get('/en/ayarlar/guvenlik?a=1', `${SESSION_COOKIE}=tok`);
    request.headers.set('x-koro-page-path', '//evil.example');
    expect(proxy(request).headers.get('x-middleware-request-x-koro-page-path')).toBe(
      '/ayarlar/guvenlik?a=1',
    );
  });

  it('Go’nun e-posta uygulama yolu → Türkçe rota (307, sorgu atılır; T-377)', () => {
    const id = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    const res = proxy(get(`/me/registrations/${id}?utm=x`));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.origin).toBe('https://koro.example');
    expect(loc.pathname).toBe(`/biletler/${id}`);
    expect(loc.search).toBe('');
  });

  it('güvenlik bildiriminin yolu (BE-205) → güvenlik ayarları (307)', () => {
    const res = proxy(get('/me/security'));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/ayarlar/guvenlik');
  });

  it('yönetim yolu: rol bilinmeden yönetim ekranına 307, sorgulu biçim hedef sorgusuyla (WEB-032)', () => {
    const id = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    const detail = new URL(proxy(get(`/admin/refund-requests/${id}`)).headers.get('location')!);
    expect(detail.pathname).toBe(`/admin/finans/iade-talepleri/${id}`);
    const res = proxy(get('/admin/incoming-transfers?status=unmatched'));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.pathname).toBe('/admin/finans/gelen-havaleler');
    expect(loc.search).toBe('?durum=unmatched');
    const order = new URL(proxy(get('/admin/orders?order_no=KR0123ABCD')).headers.get('location')!);
    expect(order.pathname).toBe('/admin/finans/siparisler');
    expect(order.search).toBe('');
  });

  it('org yolu (tür bilinmez) → oturumlu çözücü; oturumsuzsa ikinci adımda giriş, dönüş çözücüye (WEB-061)', () => {
    const org = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    const order = '0192f0a4-1111-7000-8000-000000000001';
    const res = proxy(get(`/orgs/${org}/orders/${order}?utm=x`));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.origin).toBe('https://koro.example');
    expect(loc.pathname).toBe(`/bildirim-ac/orgs/${org}/orders/${order}`);
    expect(loc.search).toBe('');

    const login = new URL(proxy(get(loc.pathname)).headers.get('location')!);
    expect(login.pathname).toBe('/giris');
    expect(login.searchParams.get('next')).toBe(loc.pathname);

    const signedIn = proxy(get(loc.pathname, `${SESSION_COOKIE}=abc`));
    expect(signedIn.headers.get('location')).toBeNull();

    // Biçim dışı org yolu çözücüye de gitmez (Next 404).
    expect(proxy(get('/orgs/not-a-uuid')).headers.get('location')).toBeNull();
  });

  it('dil önekli ya da web karşılığı olmayan uygulama yolu yönlendirilmez', () => {
    const id = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    expect(proxy(get(`/en/me/registrations/${id}`)).headers.get('location')).toBeNull();
    expect(proxy(get(`/orders/${id}`)).headers.get('location')).toBeNull();
  });

  it('sayfaya gelen form POST’u gövdesi okunmadan aynı adrese 303 (WEB-051)', () => {
    const res = proxy(
      new NextRequest(new URL('/giris?next=%2Fpanel', 'https://koro.example'), {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'email=a%40b.example&password=gizli',
      }),
    );
    expect(res.status).toBe(303);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.pathname).toBe('/giris');
    expect(loc.search).toBe('?next=%2Fpanel');
  });

  it('hassas sorgulu POST da sorgusuz adrese; Next-Action başlıklı istek Next’e bırakılır', () => {
    const post = (path: string, headers: Record<string, string> = {}) =>
      proxy(new NextRequest(new URL(path, 'https://koro.example'), { method: 'POST', headers }));
    const loc = new URL(post('/en/kayit?password=x').headers.get('location')!);
    expect(loc.pathname).toBe('/en/kayit');
    expect(loc.search).toBe('');
    expect(post('/kayit', { 'next-action': 'abc' }).headers.get('location')).toBeNull();
  });

  it('hassas adlı sorgu → sorgusuz adrese 303, oturum yönlendirmesinden önce (WEB-051)', () => {
    const login = proxy(get('/giris?email=a%40b.example&password=gizli&next=%2Fpanel'));
    expect(login.status).toBe(303);
    expect(login.headers.get('location')).toBe('https://koro.example/giris');
    // Korumalı sayfa: parola `next=` ile giriş adresine taşınmaz.
    const panel = proxy(get('/ayarlar/guvenlik?reauth.password=x'));
    expect(panel.status).toBe(303);
    expect(panel.headers.get('location')).toBe('https://koro.example/ayarlar/guvenlik');
    const en = proxy(get('/en/sifre-sifirla?token=t&new_password=x'));
    expect(en.headers.get('location')).toBe('https://koro.example/en/sifre-sifirla');
  });

  it('sayfaların kendi sorgu parametreleri dokunulmadan geçer', () => {
    expect(proxy(get('/giris?next=%2Fpanel')).headers.get('location')).toBeNull();
    const list = proxy(get('/admin/kuruluslar?ara=password&tur=club', `${SESSION_COOKIE}=tok`));
    expect(list.headers.get('location')).toBeNull();
  });

  it('public sayfada yönlendirme yok', () => {
    const res = proxy(get('/kulupler/odtu-robotik'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('belge isteğinin User-Agent’ına kabuksuz render işareti ekler; RSC isteğine eklemez (WEB-185)', () => {
    const ua = 'Mozilla/5.0 Chrome/130';
    const doc = proxy(
      new NextRequest('https://koro.example/bilesenler', { headers: { 'user-agent': ua } }),
    );
    expect(doc.headers.get('x-middleware-request-user-agent')).toBe(
      `${ua} ${DOCUMENT_RENDER_MARK}`,
    );
    const rsc = proxy(
      new NextRequest('https://koro.example/bilesenler', {
        // Next `RSC` başlığını proxy'den önce söker; istemci gezinmesinden proxy'ye kalan başlıklar bunlar.
        headers: {
          'user-agent': ua,
          accept: '*/*',
          'next-url': '/tr/panel',
          'sec-fetch-dest': 'empty',
        },
      }),
    );
    expect(rsc.headers.get('x-middleware-request-user-agent')).toBe(ua);
  });
});

describe('proxy: abonelikten çıkma (WEB-037)', () => {
  const token =
    'AQEBkPAKexwXfS6POhI0VniavA-_AAAAAGdnfHgCazFDmVsbtS3ewS3gsw7aQ-VnBtDlPdnNlG_WmY1sK4o';

  function post(path: string) {
    return new NextRequest(new URL(path, 'https://koro.example'), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'List-Unsubscribe=One-Click',
    });
  }

  it('RFC 8058 POST’u route handler’a iç yeniden yazımla gider (yönlendirme yok, sorgu atılır, CSP/dil adımı yok)', () => {
    const res = proxy(post(`/abonelikten-cik/${token}?utm=x`));
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-rewrite')).toBe(
      `https://koro.example/api/one-click-unsubscribe/${token}`,
    );
    expect(res.headers.get('content-security-policy')).toBeNull();
  });

  it('GET sayfadır: oturumsuz açılır (girişe yönlenmez), route handler’a gitmez', () => {
    const res = proxy(get(`/abonelikten-cik/${token}`));
    expect(res.headers.get('location')).toBeNull();
    // next-intl'in iç dil yeniden yazımı (`/tr/…`), handler değil.
    expect(res.headers.get('x-middleware-rewrite')).toBe(
      `https://koro.example/tr/abonelikten-cik/${token}`,
    );
    expect(res.headers.get('content-security-policy')).toMatch(/'nonce-/);
  });

  it('dil önekli ya da çok parçalı yoldaki POST route handler’a gitmez', () => {
    for (const path of [`/en/abonelikten-cik/${token}`, `/abonelikten-cik/${token}/x`]) {
      const res = proxy(post(path));
      expect(res.headers.get('x-middleware-rewrite') ?? '').not.toContain(
        '/api/one-click-unsubscribe',
      );
      // Sayfaya POST (WEB-051): aynı adrese 303 → GET sayfası.
      expect(res.status).toBe(303);
    }
  });

  it('matcher yolu kapsar (belirteçte nokta yok; `/api` hariç kalır)', () => {
    const [pattern] = config.matcher;
    const re = new RegExp(`^${pattern}$`);
    expect(re.test(`/abonelikten-cik/${token}`)).toBe(true);
    expect(re.test(`/api/one-click-unsubscribe/${token}`)).toBe(false);
  });
});

describe('proxy: Instagram onayından dönüş (WEB-152)', () => {
  it.each(['', '/en'])(
    'kod ve state adres parçasına taşınır (303; sayfa sorguyla çizilmez) %s',
    (prefix) => {
      const res = proxy(get(`${prefix}/instagram-baglantisi?code=AQ%2Fb&state=s1&utm=x`));
      expect(res.status).toBe(303);
      const loc = new URL(res.headers.get('location')!);
      expect(loc.origin + loc.pathname).toBe(`https://koro.example${prefix}/instagram-baglantisi`);
      expect(loc.search).toBe('');
      expect(Object.fromEntries(new URLSearchParams(loc.hash.slice(1)))).toEqual({
        code: 'AQ/b',
        state: 's1',
      });
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    },
  );

  it('oturumsuz da girişe yönlenmez; parametresiz sayfa olduğu gibi açılır', () => {
    const res = proxy(get('/instagram-baglantisi'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('veri silme açıklaması: geçerli onay kodu parçaya taşınır, başka metin atılır', () => {
    const code = '0f8fad5bd9cb469fa16570867728950e';
    const at = (query: string) => proxy(get(`/instagram-veri-silme?code=${query}`));
    expect(at(code).status).toBe(303);
    expect(at(code).headers.get('location')).toBe(
      `https://koro.example/instagram-veri-silme#code=${code}`,
    );
    expect(at(code).headers.get('referrer-policy')).toBe('no-referrer');
    expect(at('bizi-ara').headers.get('location')).toBe(
      'https://koro.example/instagram-veri-silme',
    );
  });

  it('istisna dar: başka yolda code yine atılır, dönüş yoluna POST 303 ile sorgusuz', () => {
    const other = proxy(get('/giris?code=x&state=y'));
    expect(other.headers.get('location')).toBe('https://koro.example/giris');
    const post = proxy(
      new NextRequest('https://koro.example/instagram-baglantisi?code=x', { method: 'POST' }),
    );
    expect(post.status).toBe(303);
    expect(post.headers.get('location')).toBe('https://koro.example/instagram-baglantisi');
  });
});

describe('config.matcher', () => {
  // Next matcher'ı yolun tamamına uygular; aynı düzenli ifadeyi burada sınıyoruz.
  const re = new RegExp(`^${config.matcher[0]}$`);
  it.each([
    '/healthz',
    '/api/revalidate',
    '/api/v1/me',
    '/robots.txt',
    '/favicon.ico',
    '/_next/static/x.js',
    // PWA (WEB-057): service worker ve kabuk dosyaları dil/oturum/sayfa CSP'si almaz.
    '/sw.js',
    '/pwa/manifest.tr.webmanifest',
    '/pwa/offline.en.html',
    '/pwa/icon-192.png',
  ])('%s proxy’ye girmez', (path) => expect(re.test(path)).toBe(false));
  it.each(['/', '/panel', '/en/kulupler/a', '/giris', '/me/registrations/x', '/posts/x'])(
    '%s proxy’den geçer',
    (path) => expect(re.test(path)).toBe(true),
  );
});

describe('dil çerezi (WEB-223)', () => {
  const NAME = '__Host-NEXT_LOCALE';
  const cookies = (res: ReturnType<typeof proxy>) => res.headers.getSetCookie();
  /** Türkçe tarayıcıdan istek: next-intl çerezi yalnız dil tarayıcınınkinden farklıysa yazar. */
  const visit = (path: string, cookie?: string) => {
    const request = get(path, cookie);
    request.headers.set('accept-language', 'tr-TR,tr;q=0.9');
    return proxy(request);
  };

  it('yeni ziyaret: __Host- önekli, Secure, Path=/, SameSite=lax, oturumluk', () => {
    expect(cookies(visit('/en/etkinlikler'))).toEqual([`${NAME}=en; Path=/; Secure; SameSite=lax`]);
    expect(cookies(visit('/etkinlikler'))).toEqual([]);
  });

  it('eski addaki dil o istekte geçerlidir, yeni ada taşınır, eskisi silinir', () => {
    const res = visit('/etkinlikler', 'NEXT_LOCALE=en');
    expect(new URL(res.headers.get('location')!).pathname).toBe('/en/etkinlikler');
    const written = cookies(res);
    expect(written).toHaveLength(2);
    expect(written).toContain(`${NAME}=en; Path=/; Secure; SameSite=lax`);
    expect(written.find((line) => line.startsWith('NEXT_LOCALE='))).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
  });

  it('yeni ad varsa o geçerlidir; adresteki dil ikisini de ezer', () => {
    const both = visit('/etkinlikler', `NEXT_LOCALE=en; ${NAME}=tr`);
    expect(both.headers.get('location')).toBeNull();
    expect(cookies(both)).toHaveLength(1);
    expect(cookies(both)[0]).toMatch(/^NEXT_LOCALE=;.*Expires=Thu, 01 Jan 1970/);

    const path = visit('/en/etkinlikler', 'NEXT_LOCALE=tr');
    expect(cookies(path)).toContain(`${NAME}=en; Path=/; Secure; SameSite=lax`);
  });

  it('tanınmayan eski değer taşınmaz; Next’e giden çerez başlığı değişmez', () => {
    expect(cookies(visit('/etkinlikler', 'NEXT_LOCALE=xx'))).toHaveLength(1);
    const header = `a=1%2F2; ${SESSION_COOKIE}=tok+/=; NEXT_LOCALE=tr`;
    const res = visit('/panel', header);
    expect(res.headers.get('x-middleware-request-cookie')).toBe(header);
  });
});
