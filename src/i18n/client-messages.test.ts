import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

import { pickMessages, SITE_CLIENT_NAMESPACES } from './client-messages';

/**
 * Genel sayfaya giden çeviri ve betik (WEB-211), kaynak taramasıyla: sayfa ve düzen dosyalarından başlayıp içe
 * aktarmalar izlenir, `'use client'` modülünden sonrası istemci sayılır.
 * - İstemci bileşeninin istediği ad alanı `SITE_CLIENT_NAMESPACES`'te yoksa ekranda metin yerine anahtar görünür.
 * - Kök düzenden ulaşılan paket her sayfaya iner: form ve Markdown kitaplıkları orada durmaz.
 */
const src = fileURLToPath(new URL('..', import.meta.url));
const locale = join(src, 'app/[locale]');

type Module = {
  client: boolean;
  code: string;
  /** Değer içe aktarmaları: sabit ve gerekince inen (`import()`). */
  imports: string[];
  lazy: string[];
  packages: string[];
};

function resolve(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/') ? join(src, spec.slice(2)) : join(dirname(from), spec);
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
    .map((end) => `${base}${end}`)
    .find((path) => existsSync(path) && statSync(path).isFile());
}

const cache = new Map<string, Module>();
function read(path: string): Module {
  const cached = cache.get(path);
  if (cached) return cached;
  const code = readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const statics = [
    ...code.matchAll(/^(?:import|export)\s+(?!type\b)(?:([^;'"]*?)\sfrom\s+)?['"]([^'"]+)['"]/gm),
  ]
    // `import { type A, type B }`: yalnız tip, derlemede düşer.
    .filter(([, names]) => {
      const list = /^\{([^}]*)\}$/.exec(names?.trim() ?? '')?.[1];
      return !list || list.split(',').some((name) => name.trim() && !/^\s*type\s/.test(name));
    })
    .map(([, , spec]) => spec!);
  const own = (spec: string) => spec.startsWith('.') || spec.startsWith('@/');
  const paths = (specs: string[]) =>
    specs
      .filter(own)
      .map((spec) => resolve(path, spec))
      .filter((found) => found !== undefined && /\.tsx?$/.test(found)) as string[];
  const found: Module = {
    client: /^\s*['"]use client['"]/.test(code),
    code,
    imports: paths(statics),
    lazy: paths([...code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map(([, spec]) => spec!)),
    packages: statics.filter((spec) => !own(spec)),
  };
  cache.set(path, found);
  return found;
}

/** Giriş dosyalarından ulaşılan istemci modülleri. */
function clientModules(entries: string[], { lazy }: { lazy: boolean }): string[] {
  const server = new Set<string>();
  const client = new Set<string>();
  const queue = entries.map((path) => ({ path, inClient: false }));
  for (let item = queue.pop(); item; item = queue.pop()) {
    const { client: directive, imports, lazy: later } = read(item.path);
    const inClient = item.inClient || directive;
    const seen = inClient ? client : server;
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    for (const path of [...imports, ...(lazy ? later : [])]) queue.push({ path, inClient });
  }
  return [...client];
}

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return /^(page|layout|template|loading|error|not-found)\.tsx$/.test(entry.name) ? [path] : [];
  });
}

const rootFiles = ['layout.tsx', 'not-found.tsx'].map((name) => join(locale, name));
/** Kök sağlayıcıyla yetinen gruplar; `/bilesenler` önizlemesi sözlüğün tamamını kendi sağlar. */
const siteFiles = ['(public)', '(auth)', '(email)', '[...yol]']
  .flatMap((group) => routeFiles(join(locale, group)))
  .filter((path) => !path.includes('/bilesenler/'));

const message = (path: string) =>
  path
    .split('.')
    .reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], tr);
const inside = (path: string, namespace: string) =>
  path === namespace || path.startsWith(`${namespace}.`);

describe('istemci çevirileri', () => {
  const modules = clientModules([...rootFiles, ...siteFiles], { lazy: true });
  const calls = modules.flatMap((path) =>
    [...read(path).code.matchAll(/\buseTranslations(?:<[^>]*>)?\(\s*([^)]*?)\s*\)/g)].map(
      ([, argument]) => ({ path: relative(src, path), argument: argument! }),
    ),
  );
  /** Çalışma anında çevrilen sabit anahtarlar (`message: 'forms.errors.required'`, `tk('sms.rateLimited')`). */
  const keys = modules.flatMap((path) =>
    [...read(path).code.matchAll(/['"`]([a-zA-Z]\w*(?:\.\w+)+)['"`]/g)]
      .map(([, key]) => key!)
      .filter((key) => typeof message(key) === 'string')
      .map((key) => ({ path: relative(src, path), key })),
  );

  it('genel sitenin istemci bileşenlerinin istediği her metin kök sağlayıcıda', () => {
    expect(modules.length).toBeGreaterThan(100); // tarama boşa düşmedi
    const covered = (path: string) => SITE_CLIENT_NAMESPACES.some((name) => inside(path, name));
    // Ad alanı değişkenle verilirse tarama göremez; tek istisna kökten çeviren `useKeyTranslator` (`errors.*`).
    expect(calls.filter(({ argument }) => !/^'[\w.]+'$/.test(argument))).toEqual([
      { path: 'lib/forms/key-translator.ts', argument: '' },
    ]);
    const missing = [
      ...calls
        .filter(({ argument }) => argument && !covered(argument.slice(1, -1)))
        .map(({ path, argument }) => `${path}: ${argument}`),
      ...keys.filter(({ key }) => !covered(key)).map(({ path, key }) => `${path}: ${key}`),
    ];
    expect(missing).toEqual([]);
  });

  it('listede kullanılmayan ad alanı yok', () => {
    const used = [...calls.map(({ argument }) => argument.slice(1, -1)), ...keys.map((k) => k.key)];
    const dynamic = ['errors', 'readerErrors']; // `problemMessageKey`: Go'nun hata kodundan
    expect(
      SITE_CLIENT_NAMESPACES.filter(
        (name) =>
          !dynamic.includes(name) && !used.some((path) => inside(path, name) || inside(name, path)),
      ),
    ).toEqual([]);
  });

  it('kök düzen yalnız bu ad alanlarını verir; paneller sözlüğün tamamını kendi sağlar', () => {
    expect(read(join(locale, 'layout.tsx')).code).toContain(
      '<NextIntlClientProvider messages={pickMessages(messages, SITE_CLIENT_NAMESPACES)}>',
    );
    for (const path of ['(app)/layout.tsx', '(org)/layout.tsx', '(admin)/layout.tsx']) {
      expect(read(join(locale, path)).code, path).toContain('<NextIntlClientProvider>');
    }
  });

  it('seçilen metinler iki dilde aynı yapıda; panel ve yönetim metni taşımaz', () => {
    for (const messages of [tr, en as unknown as typeof tr]) {
      const picked = pickMessages(messages, SITE_CLIENT_NAMESPACES);
      expect(picked.errors).toBe(messages.errors);
      expect(picked.koro).toEqual({
        club: messages.koro.club,
        source: messages.koro.source,
        university: messages.koro.university,
      });
      expect(picked).not.toHaveProperty('admin');
      expect(JSON.stringify(picked).length).toBeLessThan(JSON.stringify(messages).length / 6);
    }
    expect(() => pickMessages(tr, ['yok.boyle'])).toThrow();
  });
});

describe('her sayfaya inen betik', () => {
  it('kök ve genel site düzeni form ya da Markdown kitaplığı taşımaz', () => {
    const modules = clientModules(
      [join(locale, 'layout.tsx'), join(locale, '(public)/layout.tsx')],
      { lazy: false },
    );
    expect(modules.length).toBeGreaterThan(30);
    const heavy =
      /^(zod|react-hook-form|@hookform\/|react-markdown|remark-gfm|cmdk|@tanstack\/react-table)/;
    expect(
      modules.flatMap((path) =>
        read(path)
          .packages.filter((name) => heavy.test(name))
          .map((name) => `${relative(src, path)}: ${name}`),
      ),
    ).toEqual([]);
  });
});
