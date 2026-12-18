import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Ticaret panelinin para/IBAN kuralları (WEB-012; kaynak taraması):
 * - Tutar hesabı istemcide yok: kayan noktalı para işlemi (`parseFloat`, `toFixed`, `Math.round`, `* 100` …) ve tutar
 *   alanlarıyla aritmetik yok; biçim yalnız `lib/money.ts`'ten.
 * - Kişisel/parasal okuma önbelleğe girmez: "use cache" ve Orval TanStack hook'u yok (ham istek fonksiyonu).
 * - Tam IBAN yalnız başvuru formunun gönderdiği girdide; kullanımdan kalkan dekont alanının (`receipt_url`) değeri okunmaz
 *   (BE-127: `downloadOrgPayoutReceipt`); imzalı indirme adresleri yalnız `openSignedDownload(() => …(…, NO_STORE))` ile.
 * - Tutar bağlantı adresine (yol/sorgu) girmez.
 * - Tutar aritmetiği yasağı ticaret klasörleriyle sınırlı değil (WEB-016): bütün `features/` ve `app/` kodunda kuruşu
 *   bölme/çarpma (`/ 100`), `parseFloat`/`toFixed`, `_amount` alanıyla aritmetik, para birimi biçimi
 *   (`style: 'currency'`) ve `Intl.NumberFormat` yok; para metni yalnız `lib/money.ts`'ten.
 * - Satıcı sayfaları kulüp ve üniversite panellerinde ortak (WEB-031): rota dosyası yalnız paneli açar ve
 *   `features/<alan>/server/seller-pages.tsx`'in işleyicisini çağırır; iki panelin dosyaları tür dışında aynıdır.
 * - İade talebi (WEB-024, `features/refund-requests` + şirket/kulüp sayfaları): talep edilebilir tutar yalnız Go'nun
 *   `refundable_amount`'u (başlangıç değeri + `moneyInputSchema` üst sınırı, karşılaştırma `lib/money.ts`'te); IBAN
 *   girdisi `trIbanSchema` + otomatik doldurmasız; gösterim yalnız maskeli alan; kanıt yalnız tıklanınca `NO_STORE`.
 */
const root = fileURLToPath(new URL('.', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const COMMERCE =
  /^(features\/(offerings|sales|payees|payouts|invoices|legal-parties|refund-requests)\/|lib\/money\.ts$|app\/\[locale\]\/\(org\)\/((kulup|universite)\/\[org\]\/(teklifler|satislar|odemeler|faturalar|yasal)|sirket\/\[org\]\/(iade-talepleri|siparisler\/\[siparis\]\/iade))\/)/;

const files = sources(root)
  .map((path) => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }))
  .filter(({ path }) => COMMERCE.test(path))
  .map((f) => ({ ...f, code: strip(f.text) }));

const offenders = (pattern: RegExp) =>
  files.filter(({ code }) => pattern.test(code)).map(({ path }) => path);

/** Bütün uygulama kodu (ticaret dışı paneller dahil; WEB-016) + `lib/money.ts`. */
const allFiles = sources(root)
  .map((path) => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }))
  .filter(({ path }) => /^(features|app)\//.test(path) || path === 'lib/money.ts')
  .map((f) => ({ ...f, code: strip(f.text) }));

const allOffenders = (pattern: RegExp) =>
  allFiles.filter(({ code }) => pattern.test(code)).map(({ path }) => path);

describe('ticaret paneli: para ve IBAN', () => {
  it('taranan dosyalar', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it('"use cache" ve Orval hook’u yok', () => {
    expect(offenders(/^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m)).toEqual([]);
    expect(
      offenders(
        /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//,
      ),
    ).toEqual([]);
  });

  it('kayan noktalı para işlemi ve tutar aritmetiği yok', () => {
    expect(offenders(/\bparseFloat\b|\.toFixed\(|Math\.(round|floor|ceil|trunc)\b/)).toEqual([]);
    expect(offenders(/[*/]\s*100\b|\b100\s*[*/]/)).toEqual([]);
    expect(offenders(/_amount\b\s*[-+*/%]\s*[\w(]|[\w)]\s*[-+*/%]\s*[\w.?]*_amount\b/)).toEqual([]);
    expect(offenders(/new Intl\.NumberFormat/)).toEqual(['lib/money.ts']);
  });

  it('bütün features/ ve app/ kodunda tutar aritmetiği yok', () => {
    expect(allFiles.length).toBeGreaterThan(files.length);
    expect(allOffenders(/\bparseFloat\b|\.toFixed\(/)).toEqual([]);
    expect(allOffenders(/[*/]\s*100\b|\b100\s*[*/]/)).toEqual([]);
    expect(allOffenders(/_amount\b\s*[-+*/%]\s*[\w(]|[\w)]\s*[-+*/%]\s*[\w.?]*_amount\b/)).toEqual(
      [],
    );
    expect(allOffenders(/style:\s*['"]currency['"]|new Intl\.NumberFormat/)).toEqual([
      'lib/money.ts',
    ]);
  });

  it('tutar bağlantı adresine girmez', () => {
    expect(offenders(/href=\{[^}]*_amount/)).toEqual([]);
    expect(offenders(/query:\s*{[^}]*_amount/)).toEqual([]);
  });

  it('tam IBAN yalnız başvuru formunun gövdesinde', () => {
    const form = 'features/payees/components/bank-account-form.tsx';
    // `B.iban` sözleşme şemasıdır (değer değil).
    const access = /(?<!\bB)\.iban\b(?!_)/g;
    expect(offenders(new RegExp(access.source))).toEqual([form]);
    expect(files.find((f) => f.path === form)!.code.match(access)).toEqual(['.iban']);
  });

  it('kullanımdan kalkan dekont adresinin (receipt_url) değeri okunmaz; yalnız yokluğu, tek yerde', () => {
    const view = 'features/payouts/view.ts';
    expect(offenders(/\breceipt_url\b/)).toEqual([view]);
    // Tip adı (`Pick<…, 'receipt_url'>`) ve `!dto.receipt_url` dışında kullanım yok (BE-254 taraf işareti).
    const { code } = files.find((f) => f.path === view)!;
    expect(code.match(/\S+\breceipt_url\b/g)).toEqual(["'receipt_url", '!dto.receipt_url']);
  });

  it('imzalı indirme adresleri yalnız tıklanınca, önbelleksiz', () => {
    for (const fn of [
      'getOrderLineEvidence',
      'downloadInvoicePdf',
      'downloadLegalPartyDocument',
      'downloadOrgPayoutReceipt',
      'downloadRefundRequestEvidence',
    ]) {
      const calls = files.filter(({ code }) => new RegExp(`\\b${fn}\\(`).test(code));
      expect(calls, fn).toHaveLength(1);
      const code = calls[0]!.code;
      expect(code.match(new RegExp(`\\b${fn}\\(`, 'g')), fn).toHaveLength(1);
      expect(code, fn).toMatch(
        new RegExp(`openSignedDownload\\(\\(\\) =>\\s*${fn}\\([^)]*NO_STORE,?\\s*\\)`),
      );
    }
  });
});

describe('iade talebi: para ve IBAN (WEB-024)', () => {
  const form = 'features/refund-requests/components/refund-request-form.tsx';
  const code = (path: string) => {
    const found = files.find((f) => f.path === path);
    expect(found, path).toBeDefined();
    return found!.code;
  };

  it('taranan dosyalar: ortak parçalar ve şirket/kulüp sayfaları', () => {
    for (const path of [
      form,
      'features/refund-requests/model.ts',
      'app/[locale]/(org)/sirket/[org]/iade-talepleri/page.tsx',
      'app/[locale]/(org)/sirket/[org]/iade-talepleri/[talep]/page.tsx',
      'app/[locale]/(org)/kulup/[org]/satislar/iade-talepleri/[talep]/page.tsx',
    ]) {
      code(path);
    }
  });

  it('tutar Go’nun refundable_amount’u: başlangıç değeri ve yalnız karşılaştırılan üst sınır', () => {
    const text = code(form);
    expect(text).toMatch(/const max = line\.refundable_amount;/);
    expect(text).toMatch(/moneyInputSchema\(B\.amount, \{ max, message: AMOUNT_TOO_BIG_KEY \}\)/);
    expect(text).toMatch(/amount: moneyInputValue\(max\)/);
    expect(
      offenders(/\brefundable_amount\b\s*[-+*/%]|[-+*/%]\s*[\w.]*refundable_amount\b/),
    ).toEqual([]);
  });

  it('IBAN girdisi ön denetimli ve otomatik doldurmasız; tam IBAN yalnız formun gövdesinde', () => {
    const text = code(form);
    expect(text).toMatch(/target_iban: trIbanSchema\(B\.target_iban\)/);
    expect(text).toMatch(/<TextField\s+name="target_iban"\s+autoComplete="off"/);
    const access = /(?<![A-Z][A-Z_]*)\.target_iban\b/;
    expect(offenders(access)).toEqual([form]);
    // Görünüm modelleri yalnız Go'nun maskeli alanını taşır; satıcı görünümü hiç taşımaz.
    const model = code('features/refund-requests/model.ts');
    expect(model).toMatch(/target_iban_masked: dto\.target_iban_masked/);
    expect(model).not.toMatch(/maskIban|masked\(/);
    const seller = model.slice(
      model.indexOf('function common('),
      model.indexOf('export type BuyerRefundRequestView'),
    );
    expect(seller).not.toMatch(/target_iban|requested_by/);
  });

  it('createOrderRefundRequest yalnız formdan, gövdeye bağlı Idempotency-Key ile; kanıt şirket adına yüklenir', () => {
    expect(offenders(/\bcreateOrderRefundRequest\(/)).toEqual([form]);
    const text = code(form);
    expect(text).toMatch(
      /createOrderRefundRequest\(orgId, orderId, body, \{\s*headers: idempotency\.headers\(body\),/,
    );
    expect(text).toMatch(
      /uploadAndAttach\(values\.evidence, 'refund_request_evidence', send, \{\s*orgId,/,
    );
  });
});

describe('satıcı sayfaları kulüp ve üniversitede ortak (WEB-031)', () => {
  const panel = (kind: 'kulup' | 'universite', route: string) =>
    `app/[locale]/(org)/${kind}/[org]/${route}/page.tsx`;
  const SELLER_ROUTES = [
    'teklifler',
    'teklifler/yeni',
    'teklifler/[teklif]',
    'satislar',
    'satislar/[siparis]',
    'satislar/iade-talepleri',
    'satislar/iade-talepleri/[talep]',
    'odemeler',
    'odemeler/alacaklilar/[alacakli]',
    'odemeler/hakedisler',
    'odemeler/hakedisler/[hakedis]',
    'faturalar',
    'faturalar/[fatura]',
    'yasal',
    'yasal/[taraf]',
  ];
  const routeFiles = files.filter(({ path }) =>
    /^app\/.*\/(kulup|universite)\/\[org\]\//.test(path),
  );

  it('iki panelde de bütün satıcı sayfaları var, başka ticaret sayfası yok', () => {
    const expected = SELLER_ROUTES.flatMap((r) => [panel('kulup', r), panel('universite', r)]);
    expect(routeFiles.map((f) => f.path).sort()).toEqual(expected.sort());
  });

  it('rota dosyası yalnız paneli açar ve ortak işleyiciyi çağırır; iki panel tür dışında aynı', () => {
    for (const route of SELLER_ROUTES) {
      const club = routeFiles.find((f) => f.path === panel('kulup', route))!.code;
      const uni = routeFiles.find((f) => f.path === panel('universite', route))!.code;
      expect(club, route).toMatch(/openOrgPage\(params, 'club'\)/);
      expect(club, route).toMatch(
        /import \{ renderSeller\w+ \} from '@\/features\/[\w-]+\/server\/seller-pages';/,
      );
      expect(club, route).toMatch(/return guardOrgPage\(\(?.*renderSeller\w+\(ctx/);
      expect(club, route).not.toMatch(/\bfetchMine|getTranslations|<main\b/);
      expect(uni, route).toBe(
        club.replace("openOrgPage(params, 'club')", "openOrgPage(params, 'university')"),
      );
    }
  });
});
