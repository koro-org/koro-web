import { describe, expect, it, vi } from 'vitest';

import { PWA_COLORS } from '@/features/pwa/theme';

import { parseThemeCookie, themeAttribute, themeColors, themeCookie, THEME_COOKIE } from './theme';

const cookieHeader = vi.hoisted(() => ({ value: null as string | null }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(cookieHeader.value ? { cookie: cookieHeader.value } : {}),
}));

describe('tema tercihi (WEB-183)', () => {
  it('çerez adı koro_tema', () => {
    expect(THEME_COOKIE).toBe('koro_tema');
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
  ])('çerez başlığı %j → %s', (header, expected) => {
    expect(parseThemeCookie(header)).toBe(expected);
  });

  it('Sistem’de <html> özniteliksiz; Açık beyaz, Gece gece', () => {
    expect(themeAttribute('sistem')).toBeUndefined();
    expect(themeAttribute('beyaz')).toBe('beyaz');
    expect(themeAttribute('gece')).toBe('gece');
  });

  it('çerez: bir yıl, Path=/, SameSite=Lax; Secure yalnız HTTPS’te; Sistem siler', () => {
    expect(themeCookie('gece', true)).toBe(
      'koro_tema=gece; Max-Age=31536000; Path=/; SameSite=Lax; Secure',
    );
    expect(themeCookie('beyaz', false)).toBe(
      'koro_tema=beyaz; Max-Age=31536000; Path=/; SameSite=Lax',
    );
    expect(themeCookie('sistem', true)).toBe('koro_tema=; Max-Age=0; Path=/; SameSite=Lax; Secure');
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
