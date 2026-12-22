import { PWA_COLORS } from '@/features/pwa/theme';
import { hostCookie, readSiteCookie, siteCookieLines } from '@/lib/site-cookie';

/**
 * Kullanıcının tema tercihi (WEB-183): Sistem (varsayılan; işletim sisteminin açık/koyu tercihi), Açık (`beyaz`) ya da
 * Gece (`gece`). Tercih yalnız görünüm ayarıdır, kişisel veri ve kimlik taşımaz: `koro_tema=beyaz|gece`, bir yıl,
 * `SameSite=Lax`, HTTPS'te `__Host-` önekli ve `Secure` (`lib/site-cookie.ts`, WEB-223); "Sistem" çerezi siler. Sunucu kök layout'ta çerezi okuyup `<html data-theme>`'i
 * basar (`server.ts`), böylece ilk boyama doğru temayla gelir (betik yok, CSP değişmez). Değerler `globals.css`'teki
 * tema bloklarının adlarıdır: `[data-theme='beyaz']` sistem koyu olsa da açık, `[data-theme='gece']` her durumda
 * gece; özniteliksiz `:root` sistem tercihini izler.
 */
export const THEME_COOKIE = hostCookie('koro_tema');
export const THEME_CHOICES = ['sistem', 'beyaz', 'gece'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Çerez başlığından (`a=1; koro_tema=gece`) tercih; yoksa ya da tanınmıyorsa `sistem` (saf). */
export function parseThemeCookie(cookieHeader: string | null | undefined): ThemeChoice {
  const isTheme = (value: string): value is 'beyaz' | 'gece' =>
    value === 'beyaz' || value === 'gece';
  return readSiteCookie(cookieHeader, THEME_COOKIE, isTheme) ?? 'sistem';
}

/** `<html data-theme>` değeri: Sistem'de öznitelik yok (`prefers-color-scheme` kuralları geçerli). */
export function themeAttribute(choice: ThemeChoice): 'beyaz' | 'gece' | undefined {
  return choice === 'sistem' ? undefined : choice;
}

/** Tarayıcı çerezine yazılacak satırlar (`ThemeProvider`). "Sistem" çerezi siler. */
export function themeCookies(choice: ThemeChoice, secure: boolean): string[] {
  return siteCookieLines(THEME_COOKIE, themeAttribute(choice), { secure, maxAge: ONE_YEAR });
}

/**
 * Tarayıcı çubuğu rengi (`<meta name="theme-color">`): Sistem'de medya sorgulu iki etiket (önceki `viewport`
 * davranışı), seçili temada tek etiket.
 */
export function themeColors(choice: ThemeChoice): readonly { media?: string; color: string }[] {
  if (choice === 'beyaz') return [{ color: PWA_COLORS.light.theme }];
  if (choice === 'gece') return [{ color: PWA_COLORS.dark.theme }];
  return [
    { media: '(prefers-color-scheme: light)', color: PWA_COLORS.light.theme },
    { media: '(prefers-color-scheme: dark)', color: PWA_COLORS.dark.theme },
  ];
}
