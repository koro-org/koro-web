import { describe, expect, it } from 'vitest';

import { REQUEST_LOG_IGNORE } from '../request-log';
import {
  hasSensitiveQuery,
  isSensitiveQueryKey,
  SENSITIVE_QUERY_LOG_IGNORE,
} from './sensitive-query';

const logged = (url: string) => !SENSITIVE_QUERY_LOG_IGNORE.some((re) => re.test(url));

describe('hassas sorgu parametresi (WEB-051)', () => {
  it.each([
    'password',
    'current_password',
    'new_password',
    'reauth.password',
    'reauth.totp_code',
    'totp_code',
    'recovery_code',
    'code',
    'token',
    'access_token',
    'secret',
    'email',
    'new_email',
    'edu_email',
    'phone',
    'iban',
    'target_iban',
    'tckn',
    'PASSWORD',
    'a[password]',
  ])('%s hassas', (key) => expect(isSensitiveQueryKey(key)).toBe(true));

  // Sayfaların kendi parametreleri (Türkçe) ve girişin dönüş yolu: hassas sayılmaz.
  it.each([
    'next',
    'ara',
    'durum',
    'tur',
    'sonraki',
    'kitle',
    'q',
    'email_domain',
    'codes',
    'utm_source',
  ])('%s hassas değil', (key) => expect(isSensitiveQueryKey(key)).toBe(false));

  it('sorguda tek hassas ad yeter; değerlere bakılmaz', () => {
    expect(hasSensitiveQuery(new URLSearchParams('email=a%40b.example&password=x'))).toBe(true);
    expect(hasSensitiveQuery(new URLSearchParams('next=%2Fpanel&ara=password'))).toBe(false);
    expect(hasSensitiveQuery(new URLSearchParams(''))).toBe(false);
  });

  it('geliştirme istek logu hassas adlı sorguyu yazmaz, diğerlerini yazar', () => {
    // next.config'in kullandığı ortak liste bu kuralı taşır (link.test.ts config eşitliğini denetler).
    expect(REQUEST_LOG_IGNORE).toEqual(expect.arrayContaining(SENSITIVE_QUERY_LOG_IGNORE));
    expect(logged('/giris?email=a%40b.example&password=x')).toBe(false);
    expect(logged('/en/kayit?first_name=A&new_password=x')).toBe(false);
    expect(logged('/ayarlar?reauth.password=x')).toBe(false);
    expect(logged('/giris?password')).toBe(false);
    expect(logged('/giris?next=%2Fpanel')).toBe(true);
    expect(logged('/admin/kuruluslar?ara=password')).toBe(true);
    expect(logged('/admin/universiteler?email_domain=x')).toBe(true);
    expect(logged('/password-ipuclari')).toBe(true);
  });
});
