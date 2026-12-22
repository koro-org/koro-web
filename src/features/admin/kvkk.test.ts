import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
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
 * - Break-glass başlığı (`X-Koro-Access-Reason`) yalnız `break-glass.ts`'te kurulur (RFC 8187 UTF-8 kodlaması tek yerde).
 * - **Kişisel ölçüt istek dizgisine girmez (BE-128, WEB-020; bütün `src/`):** taşınan yedi aramanın eski GET'leri
 *   sözleşmeden kaldırıldı (BE-133) ve adları kaynakta hiç geçmez, aramalar `POST …/search` gövdesiyle; kaynakta kişisel adlı bir sorgu parametresi
 *   (`?q=`, `&email=`, `…user_id=`; Go `httpx/personalquery.go` ad kuralı) yazılmaz; sözleşmede kişisel adlı sorgu
 *   parametresi yalnız Go'nun gerekçeli izin listesindeki uçlarda (kişi değil: katalog/kurum/beceri adı).
 * - İmzalı adresler (öğrenci belgesi) yalnız tıklanınca `openSignedDownload(() => …(…, NO_STORE))`.
 * - Entegrasyon belirteçleri yalnız yazılır: tek bileşen, parola alanı, otomatik doldurma kapalı.
 * - İmzalı avatar adresi okunmaz (tek istisna WEB-068: moderatör şikâyet edilen kuruluşun logosunu kanıt olarak yeni
 *   sekmede açar, `fetchMine` önbelleksiz, görsel gömülmez); tarayıcı deposu yok (`secrets.test.ts` genel kuralı da tarar).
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
      'features/admin/privacy/dsr/components/applicant-picker.tsx',
      'features/admin/components/break-glass-read.tsx',
      'features/admin/moderation/components/reported-messages.tsx',
      'features/admin/system/components/audit-search.tsx',
      'features/admin/system/components/email-suppressions.tsx',
    ];
    for (const path of memoryOnly) {
      expect(file(path), path).not.toMatch(
        /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams|router\.(push|replace)/,
      );
    }
    const urlHelpers =
      /\bget(AdminSearchUsers|AdminListAuditEvents|AdminGetStudentProfile|AdminListUserConsents|AdminListUserDeliveries|AdminListEmailSuppressions|AdminGetReportedMessages)Url\b/;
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

  it('imzalı avatar/logo adresi okunmaz (istisna: şikâyet edilen logo, yalnız bağlantı)', () => {
    expect(
      files
        .filter(({ text }) => /\b(avatar_url|logo_url|cover_url)\b/.test(code(text)))
        .map((f) => f.path),
    ).toEqual(['features/admin/moderation/components/reported-org.tsx']);
  });

  it('her sayfa sayfa kapısından geçer (403 ya da rol yok → anlamlı ekran); genel bakışın kendi boş hâli var', () => {
    const pages = files.filter(({ path }) => path.endsWith('/page.tsx'));
    expect(pages.length).toBeGreaterThan(50);
    expect(
      pages
        .filter(({ text }) => !/return guardAdmin(Page|Action)\(/.test(text))
        .map(({ path }) => path),
    ).toEqual(['app/[locale]/(admin)/admin/page.tsx']);
  });
});

/**
 * Go `internal/platform/httpx/personalquery.go` ad kuralı (BE-128): kişiyi adlandıran ölçüt sorgu dizgisine girmez.
 * Yasak adlar + sonekler; izin listesi Go'da gerekçeli (hepsi `q`: public katalog, org adları, yönetimin katalog
 * görünümü). Go listeyi değiştirirse bu test gözden geçirme ister.
 */
const PERSONAL_NAMES = new Set([
  'q',
  'query',
  'search',
  'text',
  'term',
  'email',
  'phone',
  'name',
  'first_name',
  'last_name',
  'full_name',
  'ip',
  'ip_address',
  'user_agent',
  'address',
  'birth_date',
  'tckn',
  'national_id',
  'vkn',
  'tax_number',
  'iban',
]);
const PERSONAL_SUFFIXES = ['_email', '_phone', '_name', '_ip', '_iban', 'user_id'];
const isPersonalQueryName = (name: string) =>
  PERSONAL_NAMES.has(name.toLowerCase()) ||
  PERSONAL_SUFFIXES.some((suffix) => name.toLowerCase().endsWith(suffix));

/** Go'nun izin listesi (operationId → kişisel adlı ama kişi olmayan parametre). */
const ALLOWED_PERSONAL_QUERY: Record<string, readonly string[]> = {
  listClubs: ['q'],
  listEvents: ['q'],
  browseOfferings: ['q'],
  searchOrgs: ['q'],
  listCompanies: ['q'],
  listSkills: ['q'],
  listUniversities: ['q'],
  listDepartments: ['q'],
  adminListOrgs: ['q'],
  adminListUniversities: ['q'],
  adminListSkills: ['q'],
  listImportedEvents: ['q'],
};

/** BE-128'in taşıdığı yedi liste: eski GET (BE-133'te sözleşmeden kaldırıldı) → POST ikizi. */
const MOVED_SEARCHES: Record<string, string> = {
  adminSearchUsers: 'adminQueryUsers',
  adminListEmailSuppressions: 'adminQueryEmailSuppressions',
  adminListAuditEvents: 'adminQueryAuditEvents',
  listOrgAuditEvents: 'queryOrgAuditEvents',
  listCompanyGrantedStudents: 'queryCompanyGrantedStudents',
  adminListIncomingTransfers: 'adminQueryIncomingTransfers',
  adminListLegalParties: 'adminQueryLegalParties',
};

type Operation = {
  operationId?: string;
  deprecated?: boolean;
  parameters?: { in?: string; name?: string }[];
};

/** Sözleşme (api/openapi.yaml); YAML ayrıştırıcısı Orval'ın kendi bağımlılığı (gen-contract.mjs ile aynı). */
function contractOperations(): { method: string; path: string; op: Operation }[] {
  const require = createRequire(import.meta.url);
  const yaml = createRequire(require.resolve('orval/package.json'))('js-yaml') as {
    load: (text: string) => { paths: Record<string, Record<string, Operation>> };
  };
  const spec = yaml.load(readFileSync(join(src, '../api/openapi.yaml'), 'utf8'));
  return Object.entries(spec.paths).flatMap(([path, ops]) =>
    Object.entries(ops)
      .filter(([method]) => ['get', 'post', 'put', 'patch', 'delete', 'head'].includes(method))
      .map(([method, op]) => ({ method, path, op })),
  );
}

const upper = (id: string) => id[0]!.toUpperCase() + id.slice(1);

describe('kişisel ölçüt istek dizgisine girmez (BE-128, WEB-020)', () => {
  const operations = contractOperations();
  const byId = new Map(operations.map((o) => [o.op.operationId, o]));

  it('taşınan yedi arama sözleşmede yalnız POST ikiziyle (eski GET kaldırıldı, BE-133)', () => {
    for (const [legacy, twin] of Object.entries(MOVED_SEARCHES)) {
      expect(byId.has(legacy), legacy).toBe(false);
      expect(byId.get(twin)?.method, twin).toBe('post');
      expect(byId.get(twin)?.path, twin).toMatch(/\/search$/);
      // Aynı yolda kişisel ölçüt alan GET kalmadı (ölçütsüz bile; tek okuma yolu POST …/search).
      const listPath = byId.get(twin)!.path.replace(/\/search$/, '');
      const get = operations.find((o) => o.path === listPath && o.method === 'get');
      expect(get?.op.operationId, listPath).toBeUndefined();
    }
  });

  it('kaldırılan ve kullanımdan kalkan uçlar hiçbir yerde çağrılmaz (fonksiyon, adres yardımcısı, parametre tipi)', () => {
    const deprecated = operations.flatMap(({ op }) =>
      op.deprecated && op.operationId ? [op.operationId] : [],
    );
    const names = [...new Set([...Object.keys(MOVED_SEARCHES), ...deprecated])].flatMap((id) => [
      id,
      `get${upper(id)}Url`,
      `get${upper(id)}MockHandler`,
      `${upper(id)}Params`,
      `${upper(id)}QueryParams`,
      `${id}Response`,
    ]);
    const used = new RegExp(`\\b(${names.join('|')})\\b`);
    const allSources = [...everywhere, ...tests()];
    expect(allSources.filter(({ text }) => used.test(code(text))).map((f) => f.path)).toEqual([]);
  });

  it('aramalar POST ikiziyle, kişisel ölçüt ve imleç gövdede', () => {
    const expected: Record<string, readonly string[]> = {
      adminQueryUsers: [
        'features/admin/users/components/user-search.tsx',
        // ⌘K "kayda git" (WEB-095): yalnız seçilince, gövdeyle, bellekte.
        'features/admin/components/admin-record-search.tsx',
        // KVKK başvuru formunda başvuranın hesabını seçme (WEB-180): düğmeyle, gövdeyle, bellekte.
        'features/admin/privacy/dsr/components/applicant-picker.tsx',
      ],
      adminQueryEmailSuppressions: ['features/admin/system/components/email-suppressions.tsx'],
      adminQueryAuditEvents: ['features/admin/system/components/audit-search.tsx'],
      queryOrgAuditEvents: [
        'features/audit/components/audit-log.tsx',
        // Şirket Ayarlar → Denetim kaydı tablosu (WEB-114): aynı `orgAuditSearch` gövdesi, imleç gövdede.
        'features/audit/components/company-audit-table.tsx',
      ],
      queryCompanyGrantedStudents: ['features/company-students/components/student-list.tsx'],
      adminQueryIncomingTransfers: [
        'features/admin/finance/transfers/components/transfer-list.tsx',
      ],
      adminQueryLegalParties: ['features/admin/finance/legal-parties/components/party-list.tsx'],
    };
    for (const [fn, paths] of Object.entries(expected)) {
      const calls = everywhere.filter(({ text }) => new RegExp(`\\b${fn}\\(`).test(code(text)));
      expect(calls.map((f) => f.path).sort(), fn).toEqual([...paths].sort());
    }
    // Sunucu ilk sayfası da POST gövdesiyle (`fetchMine(…, { search })`); adres yardımcısı parametresiz.
    for (const fn of Object.values(MOVED_SEARCHES)) {
      const helper = new RegExp(`\\bget${upper(fn)}Url\\(([^)]*)\\)`, 'g');
      for (const { path, text } of everywhere) {
        for (const match of code(text).matchAll(helper)) {
          expect(match[1]!.trim(), `${path}: ${match[0]}`).toMatch(/^(ctx\.orgId)?$/);
          expect(code(text), path).toMatch(/\bsearch: /);
        }
      }
    }
  });

  it('kaynakta kişisel adlı sorgu parametresi yazılmaz (?q=, &email=, URLSearchParams)', () => {
    const literal = /[?&]([A-Za-z_]+)=/g;
    const params =
      /\.(?:set|append)\(\s*['"`]([A-Za-z_]+)['"`]|new URLSearchParams\(\s*\{([^}]*)\}/g;
    const offenders = everywhere.flatMap(({ path, text }) => {
      const body = code(text);
      const found = [...body.matchAll(literal)].map((m) => m[1]!);
      for (const m of body.matchAll(params)) {
        if (m[1]) found.push(m[1]);
        if (m[2]) found.push(...[...m[2].matchAll(/([A-Za-z_]+)\s*:/g)].map((k) => k[1]!));
      }
      return found.filter(isPersonalQueryName).map((name) => `${path}: ${name}`);
    });
    expect(offenders).toEqual([]);
  });

  it('sözleşmede kişisel adlı sorgu parametresi yalnız Go’nun izin listesindeki uçlarda', () => {
    const personal = Object.fromEntries(
      operations.flatMap(({ op }) => {
        const names = (op.parameters ?? [])
          .filter((p) => p.in === 'query' && p.name && isPersonalQueryName(p.name))
          .map((p) => p.name!);
        return names.length > 0 && op.operationId ? [[op.operationId, names]] : [];
      }),
    );
    expect(personal).toEqual(ALLOWED_PERSONAL_QUERY);
  });
});

/** Test dosyaları da (taklit işleyicileri eski GET'i taklit etmesin). */
function tests() {
  const all = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === 'generated' ? [] : all(path);
      return /\.test\.tsx?$/.test(entry.name) && path !== fileURLToPath(import.meta.url)
        ? [path]
        : [];
    });
  return all(src).map(read);
}
