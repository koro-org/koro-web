import { describe, expect, it } from 'vitest';

import {
  AUTH_PATHS,
  CONFIRM_EMAIL_CHANGE_PATH,
  dataRequestPath,
  EMAIL_LINK_REDIRECTS,
  INVITATION_ACCEPT_PATH,
  isProtectedPath,
  MOVED_PATHS,
  orgPanelPaths,
  PASSWORD_RESET_PATH,
  safeNextPath,
  ticketPath,
  VERIFY_EDU_PATH,
  VERIFY_EMAIL_PATH,
} from './routes';

describe('isProtectedPath', () => {
  it.each([
    '/panel',
    '/profil/duzenle',
    '/ayarlar',
    '/ayarlar/guvenlik',
    '/kulup',
    '/kulup/ayarlar',
    '/admin',
    '/universite',
    '/kuluplerim/sessize-alinan',
    '/kuluplerim/uyelik',
    '/etkinliklerim/etkinlik/x',
    '/duyurular/gonderi/x',
    '/duyurular/gizlediklerim',
  ])('%s korumalı', (p) => expect(isProtectedPath(p)).toBe(true));
  it.each([
    '/',
    '/kulupler/odtu-robotik',
    '/kulupler/odtu-robotik/duyurular',
    '/etkinlikler/x',
    '/gonderiler/x',
    '/sirketler/y',
    '/universiteler',
    '/universiteler/x',
    '/giris',
    '/paneller',
  ])('%s public', (p) => expect(isProtectedPath(p)).toBe(false));
});

describe('safeNextPath (açık yönlendirme yok)', () => {
  it.each([
    ['/panel?x=1', '/panel?x=1'],
    ['/kulup/ayarlar', '/kulup/ayarlar'],
    ['/biletler#bilet', '/biletler#bilet'],
    ['/panel/./x', '/panel/x'],
  ])('göreli yolu kabul eder: %s', (value, expected) => expect(safeNextPath(value)).toBe(expected));

  it.each([
    // başka origin ya da şema
    '//evil.example',
    '//evil.example/panel',
    'https://evil.example',
    'http:evil.example',
    'javascript:alert(1)',
    'data:text/html,x',
    'evil.example',
    // ters bölü (tarayıcılar `/\` → `//` sayar)
    '/\\evil.example',
    '/panel\\..\\..\\evil',
    // denetim karakteri (URL ayrıştırıcısı sekme/satır sonunu siler: `/\t/evil` → `//evil`)
    '/\t/evil.example',
    '/a\nb',
    '/a\rb',
    '/\u0000x',
    '/a\u007fb',
    // normalleşince `//` olan yollar
    '/.//evil.example',
    '/%2e%2e//evil.example',
    '/x/..//evil.example',
    // kimlik sayfaları (döngü) ve API
    '/giris',
    '/giris?next=/panel',
    '/kayit',
    '/dogrula/ogrenci',
    '/sifre-sifirla',
    '/auth/verify-email',
    '/api/v1/me',
    // boş, çok uzun
    '',
    `/${'a'.repeat(600)}`,
    null,
    undefined,
  ])('%j → varsayılan', (v) => expect(safeNextPath(v)).toBe('/panel'));

  it('varsayılan değiştirilebilir', () => expect(safeNextPath('//x', '/profil')).toBe('/profil'));
});

describe('kimlik yolları', () => {
  it('e-posta bağlantıları Go applink sözleşmesindeki yollardan Türkçe sayfalara gider', () => {
    // backend internal/platform/applink: VerifyEmail, ResetPassword, VerifyEdu, ConfirmEmailChange, AcceptInvitation
    // (değişmez yollar)
    expect(Object.fromEntries(EMAIL_LINK_REDIRECTS.map((r) => [r.source, r.destination]))).toEqual({
      '/auth/verify-email': VERIFY_EMAIL_PATH,
      '/auth/reset-password': PASSWORD_RESET_PATH,
      '/auth/verify-edu': VERIFY_EDU_PATH,
      '/auth/confirm-email-change': CONFIRM_EMAIL_CHANGE_PATH,
      '/invitations/accept': INVITATION_ACCEPT_PATH,
    });
  });

  it('kimlik sayfaları korumalı değil (oturumsuz açılır) ve robots listesinde', () => {
    for (const path of AUTH_PATHS) expect(isProtectedPath(path)).toBe(false);
    for (const { source, destination } of EMAIL_LINK_REDIRECTS) {
      expect(AUTH_PATHS.some((p) => source.startsWith(p))).toBe(true);
      expect(AUTH_PATHS.some((p) => destination === p || destination.startsWith(`${p}/`))).toBe(
        true,
      );
    }
  });
});

describe('dataRequestPath', () => {
  it('kimliği yola koyar, query string kullanmaz', () => {
    expect(dataRequestPath('0190a000-0000-7000-8000-000000000001')).toBe(
      '/ayarlar/kvkk/0190a000-0000-7000-8000-000000000001',
    );
    expect(dataRequestPath('a/b?c')).toBe('/ayarlar/kvkk/a%2Fb%3Fc');
  });
});

describe('gönderim çekmecesi (WEB-196)', () => {
  it('eski gönderim ayrıntısı adresi duyurular listesinin çekmecesine kalıcı taşınır', () => {
    expect(orgPanelPaths('club', 'o').dispatch('d')).toBe('/kulup/o/duyurular?gonderim=d');
    expect(MOVED_PATHS).toContainEqual({
      source:
        '/:panel(kulup|sirket)/:org([0-9a-fA-F-]{36})/duyurular/gonderimler/:gonderim([0-9a-fA-F-]{36})',
      destination: '/:panel/:org/duyurular?gonderim=:gonderim',
    });
  });
});

describe('Biletler (WEB-110)', () => {
  it('eski Etkinliklerim listesi ve kayıt/bilet sayfaları tek bilet sayfasına kalıcı taşınır', () => {
    expect(ticketPath('r1')).toBe('/biletler/r1');
    expect(MOVED_PATHS).toEqual(
      expect.arrayContaining([
        { source: '/etkinliklerim', destination: '/biletler' },
        {
          source: '/etkinliklerim/kayit/:kayit([0-9a-fA-F-]{36})',
          destination: '/biletler/:kayit',
        },
        {
          source: '/etkinliklerim/kayit/:kayit([0-9a-fA-F-]{36})/bilet',
          destination: '/biletler/:kayit',
        },
      ]),
    );
    expect(isProtectedPath('/biletler/r1')).toBe(true);
  });
});
