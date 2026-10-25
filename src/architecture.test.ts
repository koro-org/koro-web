import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Mimari kuralların kaynak taraması (AGENTS.md "Mimari"):
 * - Next oturum cookie'sini okumaz/çözmez: oturum modülünü yalnız proxy (iyimser yönlendirme) ve sunucu istemcisi
 *   (Go'ya iletme) kullanır; `next/headers`'tan `cookies()` yok.
 * - Kişisel veri "use cache"e girmez: önbellek yönergesi taşıyan dosya kimlikli çağrı yapamaz.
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
});
