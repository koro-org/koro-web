import 'server-only';

import { createTranslator } from 'next-intl';

import { type Locale, routing } from '@/i18n/routing';
import { NOTIFICATIONS_PATH } from '@/lib/routes';

import { manifestFileName, offlineFileName, offlinePath, PRECACHE_PATHS, pwaPath } from './files';
import { ICON_REVISION } from './icon';
import { buildManifest, type PwaTexts } from './manifest';
import { buildOfflinePage, offlinePageCsp } from './offline-page';
import { buildServiceWorker, shellVersion } from './sw-source';
import { PWA_COLORS } from './theme';

/**
 * PWA kabuğunun metin dosyaları (WEB-057): dil başına manifest ve çevrimdışı sayfası + service worker. Hepsi
 * yalnız çeviri dosyalarından ve tema token'larından türer (istek, oturum, ortam değişkeni yok); süreç başına bir
 * kez kurulur. Service worker'ın sürümü bu içeriğin özetidir.
 */
export type PwaShell = {
  /** Dosya adı (`manifest.tr.webmanifest`, `offline.en.html`) → gövde. */
  texts: ReadonlyMap<string, string>;
  offlineCsp: string;
  serviceWorker: string;
  version: string;
};

async function loadTexts(locale: Locale): Promise<PwaTexts> {
  const messages = (await import(`../../messages/${locale}.json`)).default;
  const t = createTranslator({ locale, messages, namespace: 'pwa' });
  return {
    name: t('name'),
    shortName: t('shortName'),
    description: t('description'),
    offline: {
      title: t('offline.title'),
      heading: t('offline.heading'),
      body: t('offline.body'),
      retry: t('offline.retry'),
    },
  };
}

export async function buildPwaShell(): Promise<PwaShell> {
  const texts = new Map<string, string>();
  let pushTitle = '';
  for (const locale of routing.locales) {
    const t = await loadTexts(locale);
    if (locale === routing.defaultLocale) pushTitle = t.shortName;
    texts.set(manifestFileName(locale), JSON.stringify(buildManifest(locale, t)));
    texts.set(offlineFileName(locale), buildOfflinePage(locale, t));
  }
  const offlineCsp = offlinePageCsp();
  const config = {
    precache: PRECACHE_PATHS,
    offline: Object.fromEntries(routing.locales.map((l) => [l, offlinePath(l)])),
    defaultLocale: routing.defaultLocale,
    // Push bildirimi (WEB-058): yük okunamazsa başlık, simge, bağlantısız bildirimin açtığı sayfa (proxy dili ekler).
    push: { title: pushTitle, icon: pwaPath('icon-192.png'), fallbackPath: NOTIFICATIONS_PATH },
  };
  // Sürüm: service worker'ın kendi kaynağı (sürümsüz hâli) + önbelleğe giren her dosyanın içeriği + simge çizimi.
  const version = shellVersion([
    buildServiceWorker({ ...config, version: '' }),
    ...[...texts.entries()].flat(),
    offlineCsp,
    ICON_REVISION,
    JSON.stringify(PWA_COLORS),
  ]);
  return { texts, offlineCsp, serviceWorker: buildServiceWorker({ ...config, version }), version };
}

let shell: Promise<PwaShell> | undefined;

/** Süreç başına tek kabuk (içerik derlemeyle sabit). */
export function pwaShell(): Promise<PwaShell> {
  shell ??= buildPwaShell();
  return shell;
}
