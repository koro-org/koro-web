import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

import {
  mergeMessages,
  omitMessages,
  PAGE_CLIENT_NAMESPACES,
  type PageNamespace,
  pickMessages,
  SITE_CLIENT_NAMESPACES,
} from './client-messages';

/**
 * Genel sayfaya giden çeviri ve betik (WEB-211), kaynak taramasıyla: sayfa ve düzen dosyalarından başlayıp içe
 * aktarmalar izlenir, `'use client'` modülünden sonrası istemci sayılır.
 * - İstemci bileşeninin istediği ad alanı `SITE_CLIENT_NAMESPACES`'te yoksa ekranda metin yerine anahtar görünür.
 * - Panel düzenleri `PAGE_CLIENT_NAMESPACES`'i vermez (WEB-213): isteyen ekran `<PageMessages>` ile sarmazsa aynı kusur.
 * - Kök düzenden ulaşılan paket her sayfaya iner: form ve Markdown kitaplıkları orada durmaz.
 * - Düzen ile sayfa aynı istemci modülünü çağırmaz (WEB-227): kabuk sayfanın kendi betiğine bağlanır.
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

/** Giriş dosyalarından ulaşılan modüller, sunucu ve istemci ayrı; `stop` dediği modülün içe aktardıkları izlenmez. */
function modules(
  entries: string[],
  { lazy, stop = () => false }: { lazy: boolean; stop?: (path: string) => boolean },
): { server: string[]; client: string[] } {
  const server = new Set<string>();
  const client = new Set<string>();
  const queue = entries.map((path) => ({ path, inClient: false }));
  for (let item = queue.pop(); item; item = queue.pop()) {
    const { client: directive, imports, lazy: later } = read(item.path);
    const inClient = item.inClient || directive;
    const seen = inClient ? client : server;
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    if (stop(item.path)) continue;
    for (const path of [...imports, ...(lazy ? later : [])]) queue.push({ path, inClient });
  }
  return { server: [...server], client: [...client] };
}

const clientModules = (...args: Parameters<typeof modules>) => modules(...args).client;

/** Uygulama kaynağı (testler ve test yardımcıları hariç). */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return /^(test|generated)$/.test(entry.name) ? [] : sourceFiles(path);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path] : [];
  });
}

const ROUTE_FILE = /^(page|layout|template|loading|error|not-found)\.tsx$/;
function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return ROUTE_FILE.test(entry.name) ? [path] : [];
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

/** İstemci modülünün `useTranslations(…)` çağrılarının ham argümanları (`'audit.actions'`; boşsa kök). */
const namespaceArguments = (path: string) =>
  [...read(path).code.matchAll(/\buseTranslations(?:<[^>]*>)?\(\s*([^)]*?)\s*\)/g)].map(
    ([, argument]) => argument!,
  );

/**
 * Modül `namespace`'in metnini istiyor mu: ad alanı ya da altı, tam anahtar (`'audit.actions.x'`) ya da üst ad alanından
 * göreli anahtar (`useTranslations('audit')` + `t('actions.x')`).
 */
function wants(path: string, namespace: string): boolean {
  const { code } = read(path);
  const literal = (key: string) =>
    new RegExp(`['"\`]${key.replaceAll('.', '\\.')}(?:\\.|['"\`])`).test(code);
  return (
    literal(namespace) ||
    namespaceArguments(path).some((argument) => {
      const parent = argument.slice(1, -1);
      return namespace.startsWith(`${parent}.`) && literal(namespace.slice(parent.length + 1));
    })
  );
}

describe('istemci çevirileri', () => {
  const modules = clientModules([...rootFiles, ...siteFiles], { lazy: true });
  const calls = modules.flatMap((path) =>
    namespaceArguments(path).map((argument) => ({ path: relative(src, path), argument })),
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

  it('kök düzen yalnız bu ad alanlarını verir; paneller kendi metinlerini sağlar', () => {
    expect(read(join(locale, 'layout.tsx')).code).toContain(
      '<NextIntlClientProvider messages={pickMessages(messages, SITE_CLIENT_NAMESPACES)}>',
    );
    for (const path of ['(app)/layout.tsx', '(org)/layout.tsx', '(admin)/layout.tsx']) {
      expect(read(join(locale, path)).code, path).toContain('<PanelMessages>');
    }
    // İç içe sağlayıcı üsttekinin metinlerini siler: yenisi buraya ve taramaya eklenmeden kullanılmaz.
    const providers = sourceFiles(src).filter((path) =>
      /<NextIntlClientProvider\b/.test(read(path).code),
    );
    expect(providers.map((path) => relative(src, path)).sort()).toEqual([
      'app/[locale]/(public)/bilesenler/page.tsx',
      'app/[locale]/layout.tsx',
      'i18n/add-messages.tsx',
      'i18n/panel-messages.tsx',
    ]);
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

describe('panel ekranlarının istemci çevirileri', () => {
  const groups = ['(app)', '(org)', '(admin)'];
  // Her rota dosyası tek başına: hata sınırı ve `not-found` sayfanın sarmalayıcısının dışında çizilir.
  const files = groups.flatMap((group) => routeFiles(join(locale, group)));
  /** Ad alanlarının listesi (`AddMessages` ile istemciye de iner); metin istemez. */
  const catalog = join(src, 'i18n/client-messages.ts');
  const provides = (path: string, namespace: string) =>
    [...read(path).code.matchAll(/<PageMessages namespaces=\{\[([^\]]*)\]\}>/g)].some(([, names]) =>
      names!.includes(`'${namespace}'`),
    );
  const AUDIT_PAGES = [
    '(admin)/admin/denetim/page.tsx',
    '(org)/kulup/[org]/denetim/page.tsx',
    '(org)/sirket/[org]/denetim/page.tsx',
    '(org)/universite/[org]/denetim/page.tsx',
  ];
  const ASKING: Record<PageNamespace, string[]> = {
    'audit.actions': [...AUDIT_PAGES, '(app)/ayarlar/guvenlik/page.tsx'],
    'audit.resources': AUDIT_PAGES,
  };

  it.each(PAGE_CLIENT_NAMESPACES)('%s: isteyen her ekran kendisi sağlar', (namespace) => {
    expect(files.length).toBeGreaterThan(150); // tarama boşa düşmedi
    expect(files.filter((path) => path.endsWith('error.tsx')).length).toBeGreaterThan(20);
    const missing = files.flatMap((file) =>
      clientModules([file], { lazy: true, stop: (path) => provides(path, namespace) })
        .filter((path) => path !== catalog && wants(path, namespace))
        .map((path) => `${relative(locale, file)} → ${relative(src, path)}`),
    );
    expect(missing).toEqual([]);
    // Tarama isteyenleri gerçekten görüyor ve sarmalayan ekranlar bunlar.
    const asking = files.filter((file) =>
      clientModules([file], { lazy: true }).some(
        (path) => path !== catalog && wants(path, namespace),
      ),
    );
    expect(asking.map((path) => relative(locale, path)).sort()).toEqual(
      [...ASKING[namespace]].sort(),
    );
  });

  it('değişkenle verilen ad alanları bilinir: tarama göremez, düzenin verdiği metinlerdendir', () => {
    const dynamic = clientModules(files, { lazy: true }).flatMap((path) =>
      namespaceArguments(path)
        .filter((argument) => !/^'[\w.]+'$/.test(argument))
        .map((argument) => `${relative(src, path)}: ${argument}`),
    );
    expect([...new Set(dynamic)].sort()).toEqual([
      'features/birth-date/components/exempt-note.tsx: namespace',
      'features/files/components/replace-evidence.tsx: `evidence.${purpose}`',
      'features/files/components/replace-evidence.tsx: `evidence.${target.purpose}`',
      'features/segments/components/definition-fields.tsx: `segments.definition.pickers.${dimension}`',
      'lib/forms/key-translator.ts: ',
    ]);
  });

  it('düzen metinleri ile ekranın eki sözlüğün tamamını verir', () => {
    for (const messages of [tr, en as unknown as typeof tr]) {
      const layout = omitMessages(messages, PAGE_CLIENT_NAMESPACES);
      expect(layout.audit).not.toHaveProperty('actions');
      expect(layout.audit).not.toHaveProperty('resources');
      expect(layout.audit?.outcomes).toBe(messages.audit.outcomes);
      expect(mergeMessages(layout, pickMessages(messages, PAGE_CLIENT_NAMESPACES))).toEqual(
        messages,
      );
      expect(messages.audit).toHaveProperty('actions');
    }
    expect(() => omitMessages(tr, ['audit.yok'])).toThrow();
  });
});

describe('her sayfaya inen betik', () => {
  const heavy =
    /^(zod|react-hook-form|@hookform\/|react-markdown|remark-gfm|cmdk|@tanstack\/react-table)/;
  const heavyModules = (modules: string[]) =>
    modules.flatMap((path) =>
      read(path)
        .packages.filter((name) => heavy.test(name))
        .map((name) => `${relative(src, path)}: ${name}`),
    );

  /** Üretilmiş zod dosyaları da (`generated/zod/*`) zod'u içe aktarır: oradan alınan tek sabit burada görünür. */
  const formLibraries = (found: string[]) =>
    found.filter((entry) => /: (zod|react-hook-form|@hookform)/.test(entry));

  it('kök ve genel site düzeni form ya da Markdown kitaplığı taşımaz', () => {
    const modules = clientModules(
      [join(locale, 'layout.tsx'), join(locale, '(public)/layout.tsx')],
      { lazy: false },
    );
    expect(modules.length).toBeGreaterThan(30);
    expect(heavyModules(modules)).toEqual([]);
  });

  it('oturumlu alanların düzenleri form kitaplığı taşımaz: ek doğrulama ve kapı ekranları çizilince iner (WEB-214)', () => {
    const site = ['(app)/layout.tsx', '(org)/layout.tsx'];
    const panels = [
      '(org)/kulup/[org]/layout.tsx',
      '(org)/sirket/[org]/layout.tsx',
      '(org)/universite/[org]/layout.tsx',
      '(admin)/layout.tsx',
    ];
    const heavyOf = (paths: string[]) =>
      heavyModules(
        clientModules(
          paths.map((path) => join(locale, path)),
          { lazy: false },
        ),
      );
    expect(heavyOf(site)).toEqual([]);
    // Panel kabuğunda komut menüsü (cmdk) durur; form ve şema yok.
    expect(formLibraries(heavyOf(panels))).toEqual([]);
    const layouts = [...site, ...panels].map((path) => join(locale, path));
    const forms = clientModules(layouts, { lazy: true }).map((path) => relative(src, path));
    expect(forms).toEqual(
      expect.arrayContaining([
        'components/forms/step-up-form.tsx',
        'features/consent/terms-acceptance.tsx',
        'features/signup-details/components/signup-details-prompt.tsx',
        'features/birth-date/components/birth-date-prompt.tsx',
        'features/security/components/phone-section.tsx',
      ]),
    );
  });

  it.each([
    ['/panel', '(app)', 'panel'],
    ['/kulup', '(org)', 'kulup/[org]'],
    ['/sirket', '(org)', 'sirket/[org]'],
    ['/universite', '(org)', 'universite/[org]'],
    ['/admin', '(admin)', 'admin'],
  ])('%s giriş sayfası zod ve form kitaplığı taşımaz (WEB-218)', (_, group, page) => {
    // Sayfayla birlikte üst klasörlerin düzeni, hata ve "bulunamadı" ekranları da iner.
    const files = page
      .split('/')
      .reduce((dirs, name) => [...dirs, join(dirs.at(-1)!, name)], [join(locale, group)])
      .flatMap((dir) =>
        readdirSync(dir)
          .filter((name) => ROUTE_FILE.test(name))
          .map((name) => join(dir, name)),
      );
    expect(files).toContain(join(locale, group, 'layout.tsx'));
    expect(files).toContain(join(locale, group, page, 'page.tsx'));
    const modules = clientModules(files, { lazy: false });
    expect(modules.length).toBeGreaterThan(30); // tarama boşa düşmedi
    expect(formLibraries(heavyModules(modules))).toEqual([]);
  });

  it('etkinlik ve kulüp ayrıntısının formları açılınca iner (WEB-213)', () => {
    const pages = [
      '(public)/etkinlikler/[slug]/page.tsx',
      '(public)/etkinlikler/toplanan/[toplanan]/page.tsx',
      '(public)/kulupler/[slug]/page.tsx',
    ].map((path) => join(locale, path));
    expect(heavyModules(clientModules(pages, { lazy: false }))).toEqual([]);
    const forms = clientModules(pages, { lazy: true }).map((path) => relative(src, path));
    expect(forms).toEqual(
      expect.arrayContaining([
        'features/registration/components/registration-form.tsx',
        'features/club-claims/components/club-claim-form.tsx',
        'features/feed/components/report-fields.tsx',
        'features/imported-events/components/removal-form.tsx',
      ]),
    );
  });
});

describe('kabuk sayfanın betiğini beklemez (WEB-227; neden: `shell-parts.tsx`)', () => {
  const server = (entries: string[]) => modules(entries, { lazy: false }).server;
  const names = (paths: string[], root = src) => paths.map((path) => relative(root, path)).sort();

  it('kabuk düzenleri bağlantı, simge ve logoyu `shell-parts`tan alır', () => {
    const org = ['kulup', 'sirket', 'universite'].map((kind) => `(org)/${kind}/[org]/`);
    const layouts = ['', '(app)/', '(public)/', '(admin)/', '(org)/', ...org];
    const direct = server(layouts.map((group) => join(locale, group, 'layout.tsx'))).filter(
      (path) =>
        /import \{[^}]*\bLink\b[^}]*\} from '@\/i18n\/navigation'|from '(?:lucide-react|@\/components\/koro\/koro-isaret)'/.test(
          read(path).code,
        ),
    );
    // Düzen bu dosyanın yalnız sınıf sabitini alır, bağlantısını çizmez.
    expect(names(direct)).toEqual(['features/public/components/sign-in-action.tsx']);
  });

  it('sayfalar düzenin parçalarını içe aktarmaz', () => {
    const shared = ['components/shell/shell-parts.tsx', 'i18n/panel-messages.tsx'];
    const pages = routeFiles(locale).filter(
      (path) =>
        path.endsWith('/page.tsx') &&
        server([path])
          .flatMap((found) => read(found).imports)
          .some((found) => shared.includes(relative(src, found))),
    );
    // Kurum seçme sayfaları kabuğu düzenden almaz, kendileri çizer (`OrgSiteFrame`).
    expect(names(pages, locale)).toEqual([
      '(org)/kulup/page.tsx',
      '(org)/sirket/page.tsx',
      '(org)/universite/page.tsx',
    ]);
  });
});
