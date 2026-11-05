import { createHash } from 'node:crypto';

import type { Locale } from '../../i18n/routing';
import type { PwaTexts } from './manifest';
import { PWA_TOKENS } from './theme';

/**
 * Çevrimdışı sayfası (WEB-057): service worker gezinme isteği ağa ulaşamayınca bunu gösterir. Kendi başına duran
 * statik HTML: betik yok, dış kaynak yok, kişisel veri yok, Next çalışma zamanına bağlı değil (çevrimdışıyken
 * paketler de yüklenemeyebilir). Tek satır içi `<style>` CSP'de SHA-256 özetiyle izinlidir (nonce gerekmez,
 * `unsafe-inline` yok); "Yeniden dene" düz bağlantıdır (bulunulan adres).
 */

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const palette = (tokens: (typeof PWA_TOKENS)['light' | 'dark']) =>
  `--bg:${tokens.background};--fg:${tokens.foreground};--muted:${tokens.mutedForeground};` +
  `--primary:${tokens.primary};--primary-fg:${tokens.primaryForeground}`;

/** Sayfanın tek stili (CSP özeti bu metinden hesaplanır; değişirse özet de değişir). */
export const OFFLINE_STYLE =
  `:root{color-scheme:light dark;${palette(PWA_TOKENS.light)}}` +
  `@media (prefers-color-scheme:dark){:root{${palette(PWA_TOKENS.dark)}}}` +
  `*{box-sizing:border-box}` +
  `body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:1.5rem;` +
  `background:var(--bg);color:var(--fg);line-height:1.5;` +
  `font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans',sans-serif}` +
  `main{max-width:28rem;text-align:center}` +
  `h1{font-size:1.5rem;margin:0 0 .75rem}` +
  `p{margin:0 0 1.5rem;color:var(--muted)}` +
  `a{display:inline-block;padding:.625rem 1.25rem;border-radius:.5rem;background:var(--primary);` +
  `color:var(--primary-fg);font-weight:600;text-decoration:none}` +
  `a:focus-visible{outline:2px solid var(--primary);outline-offset:3px}`;

const styleHash = () => `'sha256-${createHash('sha256').update(OFFLINE_STYLE).digest('base64')}'`;

/** Sayfanın CSP'si: varsayılan hiçbir şey; yalnız özetli stil. Çerçeveye alınmaz, form/temel adres yok. */
export function offlinePageCsp(): string {
  return [
    "default-src 'none'",
    `style-src ${styleHash()}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function buildOfflinePage(locale: Locale, texts: PwaTexts): string {
  const t = texts.offline;
  return [
    '<!doctype html>',
    `<html lang="${locale}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${escapeHtml(t.title)} · ${escapeHtml(texts.name)}</title>`,
    `<style>${OFFLINE_STYLE}</style>`,
    '</head>',
    '<body>',
    '<main id="main">',
    `<h1>${escapeHtml(t.heading)}</h1>`,
    `<p>${escapeHtml(t.body)}</p>`,
    // Boş `href` = bulunulan adres: service worker sayfayı istenen yolun yerine verdiği için bağlantı aynı sayfayı
    // yeniden ister (betiksiz "yenile").
    `<a href="">${escapeHtml(t.retry)}</a>`,
    '</main>',
    '</body>',
    '</html>',
  ].join('\n');
}
