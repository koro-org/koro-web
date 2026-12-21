import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Şirket paneli KVKK/para kuralları (WEB-013; kaynak taraması, `architecture.test.ts` ve `secrets.test.ts`'in şirket
 * paneli karşılığı):
 * - Öğrenci verisi (keşif profilleri, düzey 3 profil, CV, iletişim talepleri) ve şirketin ticari verisi (sipariş, fatura
 *   bilgisi, banka talimatı) önbelleğe girmez: "use cache" ve Orval TanStack hook'u yok (ham istek fonksiyonu).
 * - İmzalı indirme adresleri (CV, teslim kanıtı, iade talebi kanıtı; fatura PDF'i ve yasal taraf belgesi WEB-012'nin
 *   ortak bileşenlerinde, `commerce-architecture.test.ts`) yalnız tıklanınca `openSignedDownload(() => fn(…, NO_STORE))`
 *   ile alınır.
 * - İmzalı avatar adresi (`avatar_url`) okunmaz.
 * - Keşif araması ve öğrenci adı araması adres çubuğuna/geçmişe yazılmaz (yönlendirici ve URL API'si yok); öğrenci adı
 *   Go'ya `queryCompanyGrantedStudents` POST gövdesiyle gider (BE-128), eski GET çağrılmaz.
 * - Tutar hesaplanmaz (`commerce-architecture.test.ts` ile aynı kurallar): kayan noktalı para işlemi, `* 100`, tutar
 *   alanıyla aritmetik ve kendi `Intl.NumberFormat`'ı yok; biçim yalnız `lib/money.ts`'ten.
 * - IBAN yalnız havale talimatında (alıcının ödeme yapması için Go'nun verdiği hesaplar; MFA'lı alıcı yöneticisine,
 *   her erişim Go'da denetlenir); başka bileşen okumaz. Sipariş ayrıntısı banka bilgisi taşımaz (BE-127:
 *   `OrderDTO.direct_payments` kaldırıldı); doğrudan havaleler (`direct_payments`) yalnız talimatın bileşeninde.
 */
const src = fileURLToPath(new URL('../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const DIRS = [
  'features/company',
  'features/purchases',
  'features/entitlements',
  'features/discovery',
  'features/company-students',
  'features/contact-requests',
  // Alıcının iade talebi (WEB-024; satıcı ve finans görünümüyle ortak parçalar).
  'features/refund-requests',
  // Konuşmalar (WEB-047; öğrenci ve şirket yüzeyi ortak): mesaj metni kişisel veridir.
  'features/conversations',
  // Kurumlar arası iş birliği talepleri (WEB-189).
  'features/club-inquiries',
  'app/[locale]/(org)/sirket',
];

const files = DIRS.flatMap((dir) => sources(join(src, dir))).map((path) => ({
  path: relative(src, path),
  text: readFileSync(path, 'utf8'),
}));

const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('şirket paneli: önbellek ve KVKK', () => {
  it('"use cache" ve Orval sorgu/mutation hook’u yok', () => {
    expect(files.length).toBeGreaterThan(40);
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const hook =
      /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//;
    const offenders = files
      .filter(({ text }) => directive.test(text) || hook.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('imzalı indirme adresleri yalnız tıklanınca, önbelleksiz', () => {
    const fns = [
      'downloadCompanyStudentCv',
      'getOrderLineEvidence',
      'downloadRefundRequestEvidence',
    ];
    for (const fn of fns) {
      const calls = files.filter(({ text }) => new RegExp(`\\b${fn}\\(`).test(code(text)));
      expect(calls, fn).toHaveLength(1);
      const text = code(calls[0]!.text);
      expect(text.match(new RegExp(`\\b${fn}\\(`, 'g')), fn).toHaveLength(1);
      expect(text, fn).toMatch(
        new RegExp(`openSignedDownload\\(\\(\\) =>\\s*${fn}\\([^)]*NO_STORE\\)`),
      );
    }
  });

  it('imzalı avatar adresi okunmaz', () => {
    expect(
      files.filter(({ text }) => /\bavatar_url\b/.test(code(text))).map((f) => f.path),
    ).toEqual([]);
  });

  it('keşif ve öğrenci adı araması adrese yazılmaz', () => {
    const memoryOnly = [
      'features/discovery/components/discovery-search.tsx',
      'features/company-students/components/student-list.tsx',
    ];
    for (const path of memoryOnly) {
      const file = files.find((f) => f.path === path);
      expect(file, path).toBeDefined();
      expect(code(file!.text), path).not.toMatch(
        /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams/,
      );
    }
    // Öğrenci adı Go'ya da istek dizgisinde gitmez: POST ikizi (BE-128), eski GET hiç çağrılmaz.
    const students = code(files.find((f) => f.path === memoryOnly[1])!.text);
    expect(students).toMatch(/\bqueryCompanyGrantedStudents\(orgId, \{ \.\.\.\(q \? \{ q \}/);
    const page = code(
      files.find(
        (f) => f.path === 'app/[locale]/(org)/sirket/[org]/kesif/erisim-verenler/page.tsx',
      )!.text,
    );
    expect(page).toMatch(/getQueryCompanyGrantedStudentsUrl\(ctx\.orgId\), \{\s*search: /);
    expect(
      files.filter(({ text }) => /\b(get)?[lL]istCompanyGrantedStudents(Url)?\b/.test(code(text))),
    ).toEqual([]);
  });

  it('tutar hesabı yok: kayan nokta, * 100, tutar aritmetiği, kendi para biçimi yok', () => {
    const offenders = (pattern: RegExp) =>
      files.filter(({ text }) => pattern.test(code(text))).map((f) => f.path);
    expect(offenders(/\bparseFloat\b|\.toFixed\(|Math\.(round|floor|ceil|trunc)\b/)).toEqual([]);
    expect(offenders(/[*/]\s*100\b|\b100\s*[*/]/)).toEqual([]);
    expect(offenders(/_amount\b\s*[-+*/%]\s*[\w(]|[\w)]\s*[-+*/%]\s*[\w.?]*_amount\b/)).toEqual([]);
    expect(offenders(/new Intl\.NumberFormat/)).toEqual([]);
    expect(offenders(/href=\{[^}]*_amount|query:\s*{[^}]*_amount/)).toEqual([]);
  });

  it('IBAN yalnız havale talimatında', () => {
    const access = /(?<!\bB)\.iban\b(?!_)/;
    expect(files.filter(({ text }) => access.test(code(text))).map((f) => f.path)).toEqual([
      'features/purchases/components/payment-instructions.tsx',
    ]);
  });

  it('doğrudan havale hesapları yalnız havale talimatında; sipariş ayrıntısı yalnız durumunu okur', () => {
    const direct = /\.direct_payments\b(?!_)/;
    expect(files.filter(({ text }) => direct.test(code(text))).map((f) => f.path)).toEqual([
      'features/purchases/components/payment-instructions.tsx',
    ]);
  });
});
