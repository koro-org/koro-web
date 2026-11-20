import { type DisclosureContact, toContact } from '@/features/disclosure/view';
import type { ServerEnv } from '@/lib/env';

/** KoroBot bilgi sayfasının yolu (dil öneksiz; WEB-092, Q-68). Backend `INGEST_BOT_INFO_URL` = `<site>/bot`. */
export const BOT_PATH = '/bot';

/** robots.txt'te botun adı (backend `robotsAgent`; RFC 9309 grubu). */
export const BOT_AGENT = 'KoroBot';

/** Toplanan kaydın saklanma süresi (backend `imported_event` politikası varsayılanı, BE-210: bitişten 7 gün sonra). */
export const RETENTION_DAYS = 7;

export type BotView = {
  /** Botun gönderdiği User-Agent: `KoroBot/1.0 (+<bu sayfanın adresi>)` (backend `config.Ingest.UserAgent`). */
  userAgent: string;
  /** robots.txt engelleme örneği (bütün site). */
  robotsExample: string;
  /** Ayarlanmamışsa `undefined`: iletişim satırı yok, kaldırma yolu karttaki düğme. */
  contact?: DisclosureContact;
};

/**
 * Sayfanın ayardan gelen kısmı: alan adı `KORO_PUBLIC_SITE_URL`'den, iletişim `KORO_BOT_CONTACT`'tan (kodda sabit adres
 * yok). Saf; env enjekte edilir.
 */
export function botView(
  env: Pick<ServerEnv, 'KORO_PUBLIC_SITE_URL' | 'KORO_BOT_CONTACT'>,
): BotView {
  const pageUrl = new URL(BOT_PATH, env.KORO_PUBLIC_SITE_URL).toString();
  return {
    userAgent: `${BOT_AGENT}/1.0 (+${pageUrl})`,
    robotsExample: `User-agent: ${BOT_AGENT}\nDisallow: /`,
    contact: toContact(env.KORO_BOT_CONTACT),
  };
}
