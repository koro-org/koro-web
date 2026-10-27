import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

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

  it('Go’nun e-posta uygulama yolu → Türkçe rota (307, sorgu atılır; T-377)', () => {
    const id = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    const res = proxy(get(`/me/registrations/${id}?utm=x`));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.origin).toBe('https://koro.example');
    expect(loc.pathname).toBe(`/etkinliklerim/kayit/${id}`);
    expect(loc.search).toBe('');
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

  it('dil önekli ya da web karşılığı olmayan uygulama yolu yönlendirilmez', () => {
    const id = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    expect(proxy(get(`/en/me/registrations/${id}`)).headers.get('location')).toBeNull();
    expect(proxy(get(`/orders/${id}`)).headers.get('location')).toBeNull();
  });

  it('public sayfada yönlendirme yok', () => {
    const res = proxy(get('/kulupler/odtu-robotik'));
    expect(res.headers.get('location')).toBeNull();
  });
});

describe('config.matcher', () => {
  // Next matcher'ı yolun tamamına uygular; aynı düzenli ifadeyi burada sınıyoruz.
  const re = new RegExp(`^${config.matcher[0]}$`);
  it.each(['/healthz', '/api/revalidate', '/api/v1/me', '/robots.txt', '/_next/static/x.js'])(
    '%s proxy’ye girmez',
    (path) => expect(re.test(path)).toBe(false),
  );
  it.each(['/', '/panel', '/en/kulupler/a', '/giris', '/me/registrations/x', '/posts/x'])(
    '%s proxy’den geçer',
    (path) => expect(re.test(path)).toBe(true),
  );
});
