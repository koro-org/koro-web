import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Yönetim paneli KVKK/güvenlik kuralları (WEB-015; kaynak taraması, `company/kvkk.test.ts` deseni). Kapsam bütün
 * `features/admin/**` ve `app/[locale]/(admin)/**` (WEB-017 finans, WEB-018 KVKK/DPO bölümleri de buraya girer):
 * - Kişisel/yönetim verisi önbelleğe girmez: "use cache" ve Orval TanStack hook'u yok (ham istek fonksiyonu; sunucu
 *   okuması `fetchMine` no-store).
 * - Kullanıcı araması, denetim araması, e-posta bastırma ve break-glass okumaları yalnız bileşen belleğinde: bu
 *   bileşenler yönlendirici/URL API'si kullanmaz; bu uçların adres yardımcıları (`get…Url`) hiçbir yerde yok (arama
 *   ölçütü sayfa adresinden okunup sunucuda istenmez).
 * - Break-glass başlığı (`X-Koro-Access-Reason`) yalnız `break-glass.ts`'te kurulur (ASCII çevirisi tek yerde).
 * - İmzalı adresler (öğrenci belgesi) yalnız tıklanınca `openSignedDownload(() => …(…, NO_STORE))`.
 * - Entegrasyon belirteçleri yalnız yazılır: tek bileşen, parola alanı, otomatik doldurma kapalı.
 * - İmzalı avatar adresi okunmaz; tarayıcı deposu yok (`secrets.test.ts` genel kuralı da tarar).
 */
const src = fileURLToPath(new URL('../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const read = (path: string) => ({ path: relative(src, path), text: readFileSync(path, 'utf8') });
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const files = ['features/admin', 'app/[locale]/(admin)']
  .flatMap((dir) => sources(join(src, dir)))
  .map(read);
const everywhere = sources(src).map(read);

const file = (path: string) => {
  const found = files.find((f) => f.path === path);
  expect(found, path).toBeDefined();
  return code(found!.text);
};

describe('yönetim paneli: önbellek, adres ve gizli değerler', () => {
  it('"use cache" ve Orval sorgu/mutation hook’u yok', () => {
    expect(files.length).toBeGreaterThan(50);
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const hook =
      /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//;
    expect(
      files.filter(({ text }) => directive.test(text) || hook.test(text)).map((f) => f.path),
    ).toEqual([]);
  });

  it('kişi araması ve gerekçeli okumalar yalnız bellekte: yönlendirici/URL yok, sunucu adresi yok', () => {
    const memoryOnly = [
      'features/admin/users/components/user-search.tsx',
      'features/admin/users/components/user-records.tsx',
      'features/admin/components/break-glass-read.tsx',
      'features/admin/system/components/audit-search.tsx',
      'features/admin/system/components/email-suppressions.tsx',
    ];
    for (const path of memoryOnly) {
      expect(file(path), path).not.toMatch(
        /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams|router\.(push|replace)/,
      );
    }
    const urlHelpers =
      /\bget(AdminSearchUsers|AdminListAuditEvents|AdminGetStudentProfile|AdminListUserConsents|AdminListUserDeliveries|AdminListEmailSuppressions)Url\b/;
    expect(everywhere.filter(({ text }) => urlHelpers.test(code(text))).map((f) => f.path)).toEqual(
      [],
    );
  });

  it('break-glass başlığı yalnız break-glass.ts’te kurulur', () => {
    const literal = /X-Koro-(Access-Reason|Ticket-Ref)/;
    expect(everywhere.filter(({ text }) => literal.test(code(text))).map((f) => f.path)).toEqual([
      'features/admin/break-glass.ts',
    ]);
    const constant = /\b(ACCESS_REASON_HEADER|TICKET_REF_HEADER)\b/;
    expect(files.filter(({ text }) => constant.test(code(text))).map((f) => f.path)).toEqual([
      'features/admin/break-glass.ts',
    ]);
  });

  it('öğrenci belgesi imzalı adresi yalnız tıklanınca, önbelleksiz', () => {
    const calls = files.filter(({ text }) => /\badminGetEduDocument\(/.test(code(text)));
    expect(calls.map((f) => f.path)).toEqual([
      'features/admin/edu/components/edu-verifications.tsx',
    ]);
    const text = code(calls[0]!.text);
    expect(text.match(/\badminGetEduDocument\(/g)).toHaveLength(1);
    expect(text).toMatch(/openSignedDownload\(\(\) =>\s*adminGetEduDocument\([^)]*NO_STORE\)/);
  });

  it('entegrasyon belirteçleri yalnız yazılır', () => {
    const writers = everywhere.filter(({ text }) => /\badminPutIntegration\(/.test(code(text)));
    expect(writers.map((f) => f.path)).toEqual([
      'features/admin/system/components/integrations.tsx',
    ]);
    const text = code(writers[0]!.text);
    for (const name of ['access_token', 'refresh_token']) {
      expect(text).toMatch(
        new RegExp(`name="${name}"\\s+type="password"\\s+autoComplete="new-password"`),
      );
    }
    expect(text).toMatch(/form\.reset\(\)/);
  });

  it('imzalı avatar/logo adresi okunmaz', () => {
    expect(
      files
        .filter(({ text }) => /\b(avatar_url|logo_url|cover_url)\b/.test(code(text)))
        .map((f) => f.path),
    ).toEqual([]);
  });

  it('sayfalar okumayı guardAdminPage içinde yapar (403 → anlamlı ekran)', () => {
    const pages = files.filter(
      ({ path, text }) => path.endsWith('/page.tsx') && /\bfetchMine\b/.test(text),
    );
    expect(pages.length).toBeGreaterThan(10);
    expect(pages.filter(({ text }) => !/guardAdminPage\(/.test(text)).map((f) => f.path)).toEqual(
      [],
    );
  });
});
