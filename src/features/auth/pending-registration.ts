import { registrationPath } from '@/features/registration/return-path';
import { localePrefix, routing } from '@/i18n/routing';
import { isUuid } from '@/lib/ids';
import { PASSWORD_RESET_PATH, VERIFY_EMAIL_PATH } from '@/lib/routes';
import { readSiteCookie, secureCookie, siteCookieLines } from '@/lib/site-cookie';

/**
 * Doğrulama bağlantısı yalnız belirteç taşır. Aynı tarayıcıdaki yeni sekmeye de ulaşan tek bilgi, seçilen
 * etkinliğin UUID'si. Yalnız e-postanın açabileceği sayfalarda görünür (yeniden kayıtta parola belirleme de
 * gelebilir, BE-268). Hesap bilgisi, belirteç ve dönüş adresi yazılmaz. Yeni bir kayıt önceki tercihi değiştirir.
 * HTTPS'te adı `__Secure-` öneklidir: `__Host-` yalnız `Path=/` ister, bu çerez dar yolda kalır (WEB-223).
 */
const COOKIE = secureCookie('koro_kayit_etkinligi');
export const REGISTRATION_MINUTES = 30;
const MAX_AGE = REGISTRATION_MINUTES * 60;
const paths = routing.locales.flatMap((locale) =>
  [VERIFY_EMAIL_PATH, PASSWORD_RESET_PATH].map((path) => localePrefix(locale) + path),
);

export function rememberRegistration(eventId?: string): void {
  const value = eventId && isUuid(eventId) ? eventId : undefined;
  try {
    const secure = window.location.protocol === 'https:';
    const lines = paths.flatMap((path) =>
      siteCookieLines(COOKIE, value, { secure, maxAge: MAX_AGE, path }),
    );
    for (const line of lines) document.cookie = line;
  } catch {
    // Çerezler kapalıysa doğrulama ve genel giriş yine çalışır.
  }
}

/** Yalnız başarılı doğrulamada bir kez oku. Hedef her zaman uygulamanın kendi oluşturduğu etkinlik yoludur. */
export function takeRegistrationPath(): string | undefined {
  try {
    const id = readSiteCookie(document.cookie, COOKIE, (value): value is string => isUuid(value));
    rememberRegistration();
    return id ? registrationPath(id) : undefined;
  } catch {
    return undefined;
  }
}
