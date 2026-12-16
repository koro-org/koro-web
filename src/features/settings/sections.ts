import {
  ACCOUNT_SETTINGS_PATH,
  DATA_REQUESTS_PATH,
  NOTIFICATION_SETTINGS_PATH,
  PRIVACY_SETTINGS_PATH,
  SECURITY_PATH,
} from '@/lib/routes';

/**
 * Ayarlar alt menüsü (koro-design B23–B27, NOTLAR §6.3; WEB-111): beş bölüm, her biri ayrı sayfa; Gizlilik (B26)
 * kendi sayfasında ama menüde. İzinler ve şirket erişimleri Gizlilik'in bölümleridir; kullanım koşulları Hesap'taki
 * "Kabul ettiğin koşullar" kartından açılır. Anahtar `settings.sections.<key>.title`.
 */
export const SETTINGS_SECTIONS = [
  { key: 'account', href: ACCOUNT_SETTINGS_PATH },
  { key: 'security', href: SECURITY_PATH },
  { key: 'notifications', href: NOTIFICATION_SETTINGS_PATH },
  { key: 'privacy', href: PRIVACY_SETTINGS_PATH },
  { key: 'kvkk', href: DATA_REQUESTS_PATH },
] as const;
