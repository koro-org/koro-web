import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Mimari kuralların kaynak taraması (AGENTS.md "Mimari"):
 * - Next oturum cookie'sini okumaz/çözmez: oturum modülünü yalnız proxy (iyimser yönlendirme) ve sunucu istemcisi
 *   (Go'ya iletme) kullanır; `next/headers`'tan `cookies()` yok.
 * - Kişisel veri "use cache"e girmez: önbellek yönergesi taşıyan dosya kimlikli çağrı yapamaz.
 * - İmzalı kısa ömürlü görsel adresi (`logo_url`, `cover_url`) hiç okunmaz; görsel yalnız kalıcı public medya
 *   adresinden ve tek bileşenden (`PublicImage`, düz `<img>`; BE-120).
 * - Org panelleri (WEB-010) kişisel veriyi (üye listesi, üye kartı, kayıt yanıtları, özel nitelikli yanıtlar, davet
 *   e-postaları, okutmalar, dışa aktarma adresleri) önbelleğe koymaz: panel kodunda "use cache" ve Orval TanStack
 *   hook'u yok (ham istek fonksiyonu; sunucu okuması `serverFetch` no-store).
 */
const root = fileURLToPath(new URL('.', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = sources(root).map((path) => ({
  path: relative(root, path),
  text: readFileSync(path, 'utf8'),
}));

describe('mimari', () => {
  it('oturum cookie modülünü yalnız proxy ve sunucu istemcisi kullanır', () => {
    const users = files
      .filter(({ text }) =>
        /from ['"](\.\.?\/)+(lib\/)?session['"]|from ['"]@\/lib\/session['"]/.test(text),
      )
      .map(({ path }) => path)
      .sort();
    expect(users).toEqual(['lib/api/server.ts', 'proxy.ts']);
  });

  it('cookie okuyan Next API’si (cookies()) kullanılmaz', () => {
    const offenders = files
      .filter(({ text }) =>
        /import\s*{[^}]*\bcookies\b[^}]*}\s*from\s*['"]next\/headers['"]/.test(text),
      )
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('"use cache" yönergeli dosyalar kimlikli çağrı yapmaz', () => {
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const personal = /\bserverFetch\b|\bgetCurrentUser\b|next\/headers|features\/auth\/server/;
    const offenders = files
      .filter(({ text }) => directive.test(text) && personal.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('org panelleri kişisel veriyi önbelleğe koymaz: "use cache" ve Orval hook’u yok', () => {
    const panel =
      /^(features\/(org|club|members|events-manage|form-builder|checkin)|app\/\[locale\]\/\(org\))\//;
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const hook =
      /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//;
    const scanned = files.filter(({ path }) => panel.test(path));
    expect(scanned.length).toBeGreaterThan(20);
    const offenders = scanned
      .filter(({ text }) => directive.test(text) || hook.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('imzalı görsel adresleri okunmaz; <img> yalnız PublicImage’da', () => {
    const code = (text: string) =>
      text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const signed = files
      .filter(({ path }) => !path.startsWith('test/'))
      .filter(({ text }) => /\b(logo_url|cover_url)\b/.test(code(text)))
      .map(({ path }) => path);
    expect(signed).toEqual([]);
    const images = files
      .filter(({ text }) => /<img\b|from ['"]next\/image['"]/.test(code(text)))
      .map(({ path }) => path);
    expect(images).toEqual(['features/public/components/public-image.tsx']);
  });
});
