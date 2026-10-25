import {
  ACCESS_GRANTS_PATH,
  ACCOUNT_SETTINGS_PATH,
  CONSENTS_PATH,
  DATA_REQUESTS_PATH,
  NOTIFICATION_SETTINGS_PATH,
  PRIVACY_SETTINGS_PATH,
  SECURITY_PATH,
  TERMS_PATH,
} from '@/lib/routes';

/** Ayarlar bölümleri (gezinme ve dizin sayfası aynı listeden). Anahtar `settings.sections.<key>`. */
export const SETTINGS_SECTIONS = [
  { key: 'account', href: ACCOUNT_SETTINGS_PATH },
  { key: 'security', href: SECURITY_PATH },
  { key: 'notifications', href: NOTIFICATION_SETTINGS_PATH },
  { key: 'privacy', href: PRIVACY_SETTINGS_PATH },
  { key: 'consents', href: CONSENTS_PATH },
  { key: 'terms', href: TERMS_PATH },
  { key: 'accessGrants', href: ACCESS_GRANTS_PATH },
  { key: 'kvkk', href: DATA_REQUESTS_PATH },
] as const;
