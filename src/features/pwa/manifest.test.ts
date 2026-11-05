import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { ICON_FILES, manifestPath, offlinePath, PRECACHE_PATHS, PWA_FILES, pwaPath } from './files';
import { buildManifest, type PwaTexts } from './manifest';
import { buildOfflinePage, OFFLINE_STYLE, offlinePageCsp } from './offline-page';
import { PWA_COLORS } from './theme';

const texts: PwaTexts = {
  name: 'Koro',
  shortName: 'Koro',
  description: 'Açıklama',
  offline: {
    title: 'Çevrimdışısın',
    heading: 'Bağlantı <yok>',
    body: 'Metin & "tırnak"',
    retry: 'Yeniden dene',
  },
};

describe('manifest', () => {
  it('kurulabilirlik alanları: ad, kapsam, başlangıç, standalone, tema renkleri, 192 + 512 simge', () => {
    const m = buildManifest('tr', texts);
    expect(m).toMatchObject({
      id: '/',
      name: 'Koro',
      short_name: 'Koro',
      lang: 'tr',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: PWA_COLORS.light.theme,
      background_color: PWA_COLORS.light.background,
    });
    const sizes = (purpose: string) =>
      m.icons!.filter((i) => i.purpose === purpose).map((i) => i.sizes);
    expect(sizes('any')).toEqual(['192x192', '512x512']);
    expect(sizes('maskable')).toEqual(['192x192', '512x512']);
    for (const icon of m.icons!) {
      expect(icon.type).toBe('image/png');
      expect(PRECACHE_PATHS).toContain(icon.src);
    }
  });

  it('İngilizce manifest aynı uygulama kimliğiyle /en’den başlar', () => {
    const en = buildManifest('en', { ...texts, description: 'Description' });
    expect(en).toMatchObject({ id: '/', lang: 'en', start_url: '/en', scope: '/' });
  });

  it('dosya tablosu: dil başına manifest + çevrimdışı sayfası, simge seti, Apple simgesi', () => {
    expect(Object.keys(PWA_FILES).sort()).toEqual(
      [
        ...Object.keys(ICON_FILES),
        'manifest.tr.webmanifest',
        'manifest.en.webmanifest',
        'offline.tr.html',
        'offline.en.html',
      ].sort(),
    );
    expect(manifestPath('en')).toBe('/pwa/manifest.en.webmanifest');
    expect(offlinePath('tr')).toBe('/pwa/offline.tr.html');
    expect(PRECACHE_PATHS).toEqual(Object.keys(PWA_FILES).map(pwaPath));
  });
});

describe('çevrimdışı sayfası', () => {
  const html = buildOfflinePage('tr', texts);

  it('betiksiz, dış kaynaksız, dili doğru, metinler kaçışlı', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="tr">');
    expect(html).not.toMatch(/<script|<link|<img|<iframe|<form|\ssrc=|\son\w+=/i);
    expect(html).toContain('Bağlantı &lt;yok&gt;');
    expect(html).toContain('Metin &amp; &quot;tırnak&quot;');
    expect(html).toContain('<title>Çevrimdışısın · Koro</title>');
    expect(html).toContain('<main id="main">');
    expect(html).toContain('<a href="">Yeniden dene</a>');
  });

  it('CSP: varsayılan none, yalnız satır içi stilin özeti; nonce/unsafe-inline yok', () => {
    const csp = offlinePageCsp();
    const hash = createHash('sha256').update(OFFLINE_STYLE).digest('base64');
    expect(csp).toBe(
      `default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    );
    // Özet sayfadaki stilin tam metnine ait.
    expect(html).toContain(`<style>${OFFLINE_STYLE}</style>`);
    expect(csp).not.toMatch(/unsafe|nonce/);
  });
});
