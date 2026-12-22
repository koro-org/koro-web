import type { Messages } from 'next-intl';

/**
 * Tarayıcıya giden çeviriler (WEB-211). `NextIntlClientProvider` verilen bütün metinleri belgeye gömer; sözlüğün tamamı
 * (sıkıştırılmış ~125 KB, çoğu yönetim ve panel metni) her genel sayfanın belgesine giriyordu. Kök düzen yalnız genel
 * site, kimlik ve e-posta sayfalarının **istemci** bileşenlerinin kullandığı ad alanlarını verir; oturumlu alan,
 * kurum panelleri ve yönetim kendi düzeninde sözlüğün tamamını sağlar. Sunucu bileşenlerinin metni buraya yazılmaz.
 *
 * Liste elle tutulur, eksiğini ve fazlasını `client-messages.test.ts` modül grafiğinden bulur.
 */
export const SITE_CLIENT_NAMESPACES = [
  'appShell.actions',
  'auth',
  'clubClaims.form',
  'clubClaims.sheet',
  'errorPages',
  'errors',
  'feed',
  'follows.actions',
  'forms',
  'importedEvents.removal',
  'instagram.deletion',
  'instagram.return',
  'invitations',
  'koro.club',
  'koro.source',
  'koro.university',
  'org.roles',
  'readerErrors',
  'registration',
  'security.stepUp',
  'settings.emailConfirm',
  'sms',
  'terms',
  'theme',
  'ui',
  'unsubscribe',
] as const;

type Tree = { [key: string]: string | Tree };

/** Noktalı yolların alt ağaçları, aynı yapıda (`['koro.club']` → `{ koro: { club: … } }`). */
export function pickMessages(messages: Messages, paths: readonly string[]): Partial<Messages> {
  const picked: Tree = {};
  for (const path of paths) {
    const keys = path.split('.');
    const last = keys.pop()!;
    let from = messages as unknown as Tree;
    let to = picked;
    for (const key of keys) {
      from = from[key] as Tree;
      to = (to[key] ??= {}) as Tree;
    }
    const value = from[last];
    if (value === undefined) throw new Error(`çeviri ad alanı yok: ${path}`);
    to[last] = value;
  }
  return picked as unknown as Partial<Messages>;
}
