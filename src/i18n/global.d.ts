import type messages from '../messages/tr.json';
import type { routing } from './routing';

// Çeviri anahtarları ve diller tip güvenli (tr.json kaynak dosyadır; en.json aynı anahtarları taşır, test denetler).
declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
