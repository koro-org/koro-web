import { registrationPath } from '@/features/registration/return-path';
import { localePrefix, routing } from '@/i18n/routing';
import { isUuid } from '@/lib/ids';
import { PASSWORD_RESET_PATH, VERIFY_EMAIL_PATH } from '@/lib/routes';

/**
 * Doğrulama bağlantısı yalnız belirteç taşır. Aynı tarayıcıdaki yeni sekmeye de ulaşan tek bilgi, seçilen
 * etkinliğin UUID'si. Yalnız e-postanın açabileceği sayfalarda görünür (yeniden kayıtta parola belirleme de
 * gelebilir, BE-268). Hesap bilgisi, belirteç ve dönüş adresi yazılmaz. Yeni bir kayıt önceki tercihi değiştirir.
 */
const COOKIE = 'koro_kayit_etkinligi';
export const REGISTRATION_MINUTES = 30;
const MAX_AGE = REGISTRATION_MINUTES * 60;
const paths = routing.locales.flatMap((locale) =>
  [VERIFY_EMAIL_PATH, PASSWORD_RESET_PATH].map((path) => localePrefix(locale) + path),
);

export function rememberRegistration(eventId?: string): void {
  const value = eventId && isUuid(eventId) ? eventId : '';
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    for (const path of paths) {
      document.cookie = `${COOKIE}=${value}; Path=${path}; Max-Age=${value ? MAX_AGE : 0}; SameSite=Lax${secure}`;
    }
  } catch {
    // Çerezler kapalıysa doğrulama ve genel giriş yine çalışır.
  }
}

/** Yalnız başarılı doğrulamada bir kez oku. Hedef her zaman uygulamanın kendi oluşturduğu etkinlik yoludur. */
export function takeRegistrationPath(): string | undefined {
  try {
    const entry = document.cookie.split(';').find((part) => part.trim().startsWith(`${COOKIE}=`));
    const id = entry?.trim().slice(COOKIE.length + 1);
    rememberRegistration();
    return id && isUuid(id) ? registrationPath(id) : undefined;
  } catch {
    return undefined;
  }
}
