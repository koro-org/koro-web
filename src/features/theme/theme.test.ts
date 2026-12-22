import { describe, expect, it, vi } from 'vitest';

import { PWA_COLORS } from '@/features/pwa/theme';

import { parseThemeCookie, themeAttribute, themeColors, themeCookies, THEME_COOKIE } from './theme';

const cookieHeader = vi.hoisted(() => ({ value: null as string | null }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(cookieHeader.value ? { cookie: cookieHeader.value } : {}),
}));

describe('tema tercihi (WEB-183)', () => {
  it('çerez adı __Host-koro_tema, HTTP’de koro_tema (WEB-223)', () => {
    expect(THEME_COOKIE).toEqual({ name: '__Host-koro_tema', plain: 'koro_tema' });
  });

  it.each([
    [null, 'sistem'],
    ['', 'sistem'],
    ['koro_tema=gece', 'gece'],
    ['a=1; koro_tema=beyaz; b=2', 'beyaz'],
    ['koro_tema=mavi', 'sistem'],
    ['koro_tema=', 'sistem'],
    ['x_koro_tema=gece', 'sistem'],
    ['koro_tema=GECE', 'sistem'],
    ['__Host-koro_tema=gece', 'gece'],
    ['koro_tema=beyaz; __Host-koro_tema=gece', 'gece'],
    ['__Secure-koro_tema=gece', 'sistem'],
  ])('çerez başlığı %j → %s', (header, expected) => {
    expect(parseThemeCookie(header)).toBe(expected);
  });

  it('Sistem’de <html> özniteliksiz; Açık beyaz, Gece gece', () => {
    expect(themeAttribute('sistem')).toBeUndefined();
    expect(themeAttribute('beyaz')).toBe('beyaz');
    expect(themeAttribute('gece')).toBe('gece');
  });

  it('çerez: bir yıl, Path=/, SameSite=Lax; önek ve Secure yalnız HTTPS’te; Sistem siler', () => {
    const gone = 'koro_tema=; Max-Age=0; Path=/; SameSite=Lax; Secure';
    expect(themeCookies('gece', true)).toEqual([
      '__Host-koro_tema=gece; Max-Age=31536000; Path=/; SameSite=Lax; Secure',
      gone,
    ]);
    expect(themeCookies('sistem', true)).toEqual([`__Host-${gone}`, gone]);
    expect(themeCookies('beyaz', false)).toEqual([
      'koro_tema=beyaz; Max-Age=31536000; Path=/; SameSite=Lax',
    ]);
  });

  it('theme-color: Sistem’de medya sorgulu iki renk, seçili temada tek renk', () => {
    expect(themeColors('sistem')).toEqual([
      { media: '(prefers-color-scheme: light)', color: PWA_COLORS.light.theme },
      { media: '(prefers-color-scheme: dark)', color: PWA_COLORS.dark.theme },
    ]);
    expect(themeColors('beyaz')).toEqual([{ color: PWA_COLORS.light.theme }]);
    expect(themeColors('gece')).toEqual([{ color: PWA_COLORS.dark.theme }]);
  });

  it('sunucu isteğin çerez başlığından okur (readThemeChoice)', async () => {
    const { readThemeChoice } = await import('./server');
    cookieHeader.value = '__Host-koro_session=abc; koro_tema=gece';
    await expect(readThemeChoice()).resolves.toBe('gece');
    cookieHeader.value = null;
    await expect(readThemeChoice()).resolves.toBe('sistem');
  });
});
