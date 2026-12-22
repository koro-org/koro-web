import type { Messages } from 'next-intl';

/**
 * Tarayıcıya giden çeviriler (WEB-211). `NextIntlClientProvider` verilen bütün metinleri belgeye gömer; sözlüğün tamamı
 * (sıkıştırılmış ~125 KB, çoğu yönetim ve panel metni) her genel sayfanın belgesine giriyordu. Kök düzen yalnız genel
 * site, kimlik ve e-posta sayfalarının **istemci** bileşenlerinin kullandığı ad alanlarını verir; oturumlu alan,
 * kurum panelleri ve yönetim kendi düzeninde (`PanelMessages`) `PAGE_CLIENT_NAMESPACES` dışındaki sözlüğü sağlar. Sunucu bileşenlerinin metni buraya yazılmaz.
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

/**
 * Yalnız birkaç panel ekranının kullandığı büyük ad alanları (WEB-213): grup düzenleri bunları **vermez**, ekran kendisi
 * `<PageMessages namespaces={[…]}>` ile ekler. Eksik kalırsa ad yerine ham anahtar ya da kod çizilir;
 * `client-messages.test.ts` her panel rotasını tarar.
 */
export const PAGE_CLIENT_NAMESPACES = [
  // Denetim işlemlerinin adları (433 ad, sıkıştırılmış ~7 KB): denetim ekranları ve güvenlik geçmişi.
  'audit.actions',
  // İlgili kaydın türü (77 ad, WEB-215): yalnız denetim ekranları.
  'audit.resources',
] as const;
export type PageNamespace = (typeof PAGE_CLIENT_NAMESPACES)[number];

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

/** Sözlük, verilen noktalı yollar olmadan (girdi değişmez). */
export function omitMessages(messages: Messages, paths: readonly string[]): Partial<Messages> {
  const omit = (tree: Tree, [key, ...rest]: string[]): Tree => {
    const value = tree[key!];
    if (value === undefined) throw new Error(`çeviri ad alanı yok: ${paths.join(', ')}`);
    if (rest.length > 0) return { ...tree, [key!]: omit(value as Tree, rest) };
    return Object.fromEntries(Object.entries(tree).filter(([name]) => name !== key));
  };
  return paths.reduce<Tree>(
    (tree, path) => omit(tree, path.split('.')),
    messages as unknown as Tree,
  ) as unknown as Partial<Messages>;
}

/** İki sözlük parçasının birleşimi; aynı metin iki yerdeyse `extra` kazanır. */
export function mergeMessages(
  base: Partial<Messages>,
  extra: Partial<Messages>,
): Partial<Messages> {
  const merge = (a: Tree, b: Tree): Tree => {
    const merged = { ...a };
    for (const [key, value] of Object.entries(b)) {
      const old = merged[key];
      merged[key] =
        typeof old === 'object' && typeof value === 'object' ? merge(old, value) : value;
    }
    return merged;
  };
  return merge(base as unknown as Tree, extra as unknown as Tree) as unknown as Partial<Messages>;
}
