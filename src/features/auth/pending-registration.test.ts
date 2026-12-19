// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { rememberRegistration, takeRegistrationPath } from './pending-registration';

const ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
const visit = (path: string) => window.history.replaceState(null, '', path);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  rememberRegistration();
  visit('/');
});

describe('E-posta doğrulamasında etkinliğe dönüş', () => {
  it('yalnız etkinlik kimliği, yalnız e-posta yolları, tüm dillerde tek kullanım', () => {
    visit('/en/kayit/');
    rememberRegistration(ID);
    for (const path of ['/giris', '/kayit', '/api/v1/me', '/panel', '/dogrula-baska']) {
      visit(path);
      expect(document.cookie).toBe('');
    }
    for (const path of ['/dogrula/', '/sifre-sifirla', '/en/sifre-sifirla/', '/en/dogrula']) {
      visit(path);
      expect(document.cookie).toBe(`koro_kayit_etkinligi=${ID}`);
    }
    expect(takeRegistrationPath()).toBe(`/etkinlikler/${ID}#kayit`);
    visit('/dogrula');
    expect(takeRegistrationPath()).toBeUndefined();
    visit('/en/sifre-sifirla');
    expect(document.cookie).toBe('');
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });

  it('etkinliksiz yeni hesap açılışı önceki hedefi siler', () => {
    rememberRegistration(ID);
    rememberRegistration();
    visit('/dogrula');
    expect(takeRegistrationPath()).toBeUndefined();
  });

  it('30 dakika sonra süresi dolar', () => {
    vi.useFakeTimers();
    rememberRegistration(ID);
    vi.advanceTimersByTime(30 * 60 * 1000 + 1);
    visit('/dogrula');
    expect(takeRegistrationPath()).toBeUndefined();
  });

  it.each(['//dis.test', '/panel', 'https://dis.test', ID + '#token=deger', 'ornek@ornek.test'])(
    'kimlik dışındaki değer yazılmaz, değiştirilmiş çerez de işlenmez: %s',
    (value) => {
      visit('/dogrula');
      rememberRegistration(value);
      expect(document.cookie).toBe('');
      document.cookie = `koro_kayit_etkinligi=${value}; Path=/dogrula`;
      expect(takeRegistrationPath()).toBeUndefined();
      expect(document.cookie).toBe('');
    },
  );

  it('çerez kapalıysa kayıt ve doğrulamayı kesmez', () => {
    const deny = () => {
      throw new DOMException('SecurityError');
    };
    vi.spyOn(document, 'cookie', 'get').mockImplementation(deny);
    vi.spyOn(document, 'cookie', 'set').mockImplementation(deny);
    rememberRegistration(ID);
    expect(takeRegistrationPath()).toBeUndefined();
  });
});
