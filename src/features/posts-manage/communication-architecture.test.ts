import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Kulübün iletişim alanı (WEB-011: gönderiler, dağıtımlar, segmentler, denetim kaydı) org paneli kuralına uyar
 * (WEB-010 `architecture.test.ts` ile aynı ilke; ortak dosyaya dokunmadan bu alanı tarar): "use cache" ve Orval
 * TanStack hook'u yok (denetim kaydının aktör/IP'si kişisel veridir, sorgu önbelleğine girmez), eylemler ham istek
 * fonksiyonuyla; imzalı görsel adresi (`MediaDTO.url`) `<img>`'e verilmez.
 */
const src = fileURLToPath(new URL('../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const roots = [
  'features/posts-manage',
  'features/outreach',
  'features/segments',
  'features/audit',
  // Dağıtımlar (Gönderimler) ve segmentler (Kitleler) Duyurular'ın altında (WEB-113).
  'app/[locale]/(org)/kulup/[org]/duyurular',
  'app/[locale]/(org)/kulup/[org]/denetim',
  // Şirket segmentleri (WEB-046), duyuruları ve dağıtımları (WEB-052) aynı kurala uyar.
  'app/[locale]/(org)/sirket/[org]/duyurular',
];

const files = roots.flatMap((root) =>
  sources(join(src, root)).map((path) => ({
    path: relative(src, path),
    text: readFileSync(path, 'utf8'),
  })),
);

describe('kulüp iletişim alanı', () => {
  it('"use cache" ve Orval hook’u yok', () => {
    expect(files.length).toBeGreaterThan(20);
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const hook =
      /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//;
    const offenders = files
      .filter(({ text }) => directive.test(text) || hook.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('duyuru ve dağıtım rota dosyaları kulüpte ve şirkette yalnız panel türüyle ayrışır (ortak `render…`)', () => {
    const routes = files.filter(
      ({ path }) => path.includes('/duyurular/') && !path.includes('/kitleler/'),
    );
    const club = routes.filter(({ path }) => path.includes('/kulup/'));
    expect(club.length).toBe(7);
    // Şirketin Gönderimler listesi koro-design v1.2'de kalktı (WEB-166): rota yalnız Gönderiler'e yönlendirir.
    const companyOnly = ['/duyurular/gonderimler/page.tsx'];
    for (const { path, text } of club) {
      const twin = routes.find((r) => r.path === path.replace('/kulup/', '/sirket/'));
      expect(twin, path).toBeDefined();
      if (companyOnly.some((suffix) => path.endsWith(suffix))) {
        expect(twin!.text, path).toContain("redirect({ href: orgPanelPaths('company', org).posts");
        continue;
      }
      expect(twin!.text.replace("'company'", "'club'"), path).toBe(text);
    }
  });

  it('görsel ve denetim kaydı adresleri/kişisel alanları <img>’e ya da bağlantıya gitmez', () => {
    const offenders = files
      .filter(({ text }) => /<img\b|src=\{[^}]*\.url\}|href=\{[^}]*\.url\}/.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });
});
