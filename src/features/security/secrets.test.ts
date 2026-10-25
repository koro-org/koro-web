import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * İstemcide sır saklanmaz (WEB-004 kabul kriteri; kaynak taraması):
 * - MFA kurulum sırrı, kurtarma kodları ve doğrulama kodu dönen/alan uçlar Orval'ın mutation hook'larıyla değil ham
 *   istek fonksiyonlarıyla çağrılır: hook, yanıtı ve değişkenleri TanStack `MutationCache`'te tutar.
 * - İmzalı indirme adresi sorgu hook'uyla alınmaz (sorgu önbelleğine girer).
 * - Uygulama kodu tarayıcı deposuna (Web Storage, IndexedDB, cookie) yazmaz; arayüz kodu (`features/`,
 *   `components/`) konsola yazdırmaz (sunucu kapanış logu `lib/shutdown.ts` bu kuralın dışında).
 */
const src = fileURLToPath(new URL('../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ['generated', 'test'].includes(entry.name) ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = sources(src).map((path) => ({
  path: relative(src, path),
  text: readFileSync(path, 'utf8'),
}));

const offenders = (pattern: RegExp, scope: (path: string) => boolean = () => true) =>
  files.filter(({ path, text }) => scope(path) && pattern.test(text)).map(({ path }) => path);

const ui = (path: string) => /^(features|components)\//.test(path);

describe('istemcide sır yok', () => {
  it('sır/kod taşıyan uçlar mutation hook’uyla çağrılmaz', () => {
    expect(offenders(/\buse(EnrollTotp|ConfirmTotp|RegenerateRecoveryCodes|VerifyMfa)\b/)).toEqual(
      [],
    );
  });

  it('imzalı indirme adresleri sorgu hook’uyla alınmaz', () => {
    expect(offenders(/\buse(DownloadMyCv|DownloadMyDataExport)\b/)).toEqual([]);
  });

  it('tarayıcı deposu ve konsol kullanılmaz', () => {
    expect(offenders(/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/)).toEqual([]);
    expect(offenders(/\bconsole\.(log|info|debug|warn|error)\b/, ui)).toEqual([]);
  });

  it('otpauth URI’si çizilmez (sır bir URL’ye girmez)', () => {
    expect(offenders(/otpauth_uri/)).toEqual([]);
  });
});
