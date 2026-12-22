import { describe, expect, it } from 'vitest';

import {
  hasPlainCookie,
  hostCookie,
  readSiteCookie,
  secureCookie,
  siteCookieLines,
} from './site-cookie';

const COOKIE = hostCookie('tercih');
const any = (value: string): value is string => value !== '';

describe('sitenin çerezleri (WEB-223)', () => {
  it.each([
    [null, undefined],
    ['', undefined],
    ['tercih=eski', 'eski'],
    ['a=1; __Host-tercih=yeni; b=2', 'yeni'],
    ['tercih=eski; __Host-tercih=yeni', 'yeni'],
    ['__Host-tercih=; tercih=eski', 'eski'],
    ['x_tercih=1; tercihler=2; a=tercih=3', undefined],
    ['tercih=a=b', 'a=b'],
  ])('okuma: %j → %j (önekli ad önce)', (header, expected) => {
    expect(readSiteCookie(header, COOKIE, any)).toBe(expected);
  });

  it('kabul edilmeyen değer yok sayılır', () => {
    const isB = (value: string): value is 'b' => value === 'b';
    expect(readSiteCookie('__Host-tercih=a; tercih=b', COOKIE, isB)).toBe('b');
    expect(readSiteCookie('__Host-tercih=a', COOKIE, isB)).toBeUndefined();
  });

  it('HTTPS: önekli ad + Secure, eski ad silinir; HTTP: yalnız öneksiz ad', () => {
    expect(siteCookieLines(COOKIE, 'x', { secure: true, maxAge: 60 })).toEqual([
      '__Host-tercih=x; Max-Age=60; Path=/; SameSite=Lax; Secure',
      'tercih=; Max-Age=0; Path=/; SameSite=Lax; Secure',
    ]);
    expect(siteCookieLines(COOKIE, 'x', { secure: false, maxAge: 60 })).toEqual([
      'tercih=x; Max-Age=60; Path=/; SameSite=Lax',
    ]);
    expect(
      siteCookieLines(secureCookie('dar'), undefined, { secure: true, maxAge: 60, path: '/yol' }),
    ).toEqual([
      '__Secure-dar=; Max-Age=0; Path=/yol; SameSite=Lax; Secure',
      'dar=; Max-Age=0; Path=/yol; SameSite=Lax; Secure',
    ]);
  });

  it('taşınacak eski çerez: yalnız öneksiz ad', () => {
    expect(hasPlainCookie('a=1; tercih=x', COOKIE)).toBe(true);
    expect(hasPlainCookie('__Host-tercih=x', COOKIE)).toBe(false);
    expect(hasPlainCookie(null, COOKIE)).toBe(false);
  });
});
