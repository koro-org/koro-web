import { type DisclosureContact, toContact } from '@/features/disclosure/view';
import type { ServerEnv } from '@/lib/env';
import { BOT_INFO_PATH } from '@/lib/routes';

export { KOROBOT_ANCHOR, SOURCES_PATH } from '@/lib/routes';

/** "Kulübünü sahiplen" bölümünün çapası ("Kulüpler için" sayfasının "Sahiplenme nasıl işler?" bağlantısı; WEB-112). */
export const CLAIM_ANCHOR = 'sahiplen';

/** robots.txt'te botun adı (backend `robotsAgent`; RFC 9309 grubu). */
export const BOT_AGENT = 'KoroBot';

/** Toplanan kaydın saklanma süresi (backend `imported_event` politikası varsayılanı, BE-210: bitişten 7 gün sonra). */
export const RETENTION_DAYS = 7;

export type BotView = {
  /**
   * Botun gönderdiği User-Agent: `KoroBot/1.0 (+<site>/bot)` (backend `config.Ingest.UserAgent`). Adres değişmez
   * (07 Ç-15): `/bot` bu sayfanın `#korobot` bölümüne 308 ile yönlenir.
   */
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
  const pageUrl = new URL(BOT_INFO_PATH, env.KORO_PUBLIC_SITE_URL).toString();
  return {
    userAgent: `${BOT_AGENT}/1.0 (+${pageUrl})`,
    robotsExample: `User-agent: ${BOT_AGENT}\nDisallow: /`,
    contact: toContact(env.KORO_BOT_CONTACT),
  };
}
