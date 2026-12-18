import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Finans yönetiminin para/IBAN/dört göz kuralları (WEB-017; kaynak taraması, `commerce-architecture.test.ts` ve
 * `admin/kvkk.test.ts` deseni). Kapsam `features/admin/finance/**` ve `app/[locale]/(admin)/admin/finans/**`:
 * - Go hiçbir finans yanıtında tam IBAN döndürmez (BE-129): tam IBAN alanlarına (`iban`, `iban_snapshot`, `sender_iban`,
 *   `target_iban`, `refund_iban`) değer olarak yalnız IBAN girdisi olan formlar erişir; görünüm eşlemesi Go'nun maskeli
 *   alanlarını (`*_masked`) aynen aktarır, web yeniden maskelemez. Bütün `src/` taranır: tam IBAN yanıt alanı okunmaz.
 * - Q-27 "IBAN'ı göster": gerekçeli gösterme uçları (`adminReveal…Iban`, BE-129) **yalnız** `components/iban-reveal.tsx`
 *   bileşeninden, ham fonksiyonla, `NO_STORE` ve `breakGlassHeaders` gerekçesiyle çağrılır; numara yalnız o bileşenin
 *   durumunda (ekran + pano), `REVEAL_SECONDS` / Gizle / `pagehide` / bileşenin kalkışıyla silinir; adres, depo, log,
 *   sorgu önbelleği ve dışa aktarılan bir okuma yok. Beş ekran (banka hesabı, hakediş, tahsilat hesabı, havale
 *   gönderici/iade hedefi, iade) bu bileşeni kendi hedefiyle kullanır.
 * - Alacak tahsilatında kalem kimliği elle yazılmaz: alacaklı araması + Go'nun açık alacak kalemlerinden seçim.
 * - IBAN girdileri otomatik doldurmasız; IBAN'lı kayıt gövdesi `Idempotency-Key` tutucusuna yalnız özetiyle girer (WEB-137).
 * - İmzalı adresler (banka hesabı kanıtı, hukuki taraf belgesi) yalnız tıklanınca `openSignedDownload` + `NO_STORE`;
 *   kullanımdan kalkan dekont alanı (`receipt_url`) burada okunmaz (taraf işareti `payouts/view.ts`; dekont `PayoutDetails` → `downloadOrgPayoutReceipt`).
 * - `match_confidence` yalnız gösterim: sıralama/süzme/otomatik eşleştirme yok, referans kodu formda ön dolu değil.
 * - Havale, taraf ve sipariş aramaları yalnız bileşen belleğinde (yönlendirici/URL API'si yok).
 * - Geri alınamaz para adımları açık onay kutusu (`warning` → `AcknowledgeGate`) arkasında.
 * - Alıcının iade talebi (WEB-024): karar uçları yalnız karar bileşeninden; talebi açan kişi adım görmez (dört göz);
 *   kabul `Idempotency-Key`'i gerçek gövdeyle, tutar formda yok (Go'nun).
 */
const src = fileURLToPath(new URL('../../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const files = ['features/admin/finance', 'app/[locale]/(admin)/admin/finans']
  .flatMap((dir) => sources(join(src, dir)))
  .map((path) => ({ path: relative(src, path), code: strip(readFileSync(path, 'utf8')) }));

const file = (suffix: string) => {
  const found = files.find((f) => f.path.endsWith(suffix));
  expect(found, suffix).toBeDefined();
  return found!.code;
};

const offenders = (pattern: RegExp) => files.filter((f) => pattern.test(f.code)).map((f) => f.path);

const F = 'features/admin/finance/';

describe('finans yönetimi: IBAN', () => {
  it('taranan dosyalar', () => {
    expect(files.length).toBeGreaterThan(40);
  });

  it('tam IBAN alanına değer olarak yalnız IBAN girdili formlar erişir', () => {
    // `C.iban`, `MATCH.refund_iban` … sözleşme şemasıdır (değer değil).
    const access = /(?<![A-Z][A-Z_]*)\.(iban|iban_snapshot|sender_iban|target_iban|refund_iban)\b/;
    expect(offenders(access).sort()).toEqual(
      [
        `${F}components/iban-reveal.tsx`,
        `${F}refund-requests/components/refund-request-decision.tsx`,
        `${F}refunds/components/create-refund-form.tsx`,
        `${F}transfers/components/transfer-entry.tsx`,
        `${F}transfers/components/transfer-steps.tsx`,
      ].sort(),
    );
    // Eşleme Go'nun maskeli alanlarını aynen aktarır (BE-129); yeniden maskeleme yok.
    const view = file(`${F}view.ts`);
    for (const [field, from] of [
      ['iban_masked', 'dto'],
      ['sender_iban_masked', 'dto'],
      ['target_iban_masked', 'dto'],
      ['target_iban_masked', 'r'],
    ] as const) {
      expect(view).toMatch(new RegExp(`\\b${field}: ${from}\\.${field}\\b`));
    }
    expect(view).not.toMatch(/\bmaskIban\b|\bmasked\(/);
  });

  it('bütün src/: tam IBAN yanıt alanı okunmaz; gösterme uçları yalnız IbanReveal’dan (Q-27)', () => {
    const everywhere = sources(src)
      .filter((path) => !path.includes('/lib/api/generated/'))
      .map((path) => ({ path: relative(src, path), code: strip(readFileSync(path, 'utf8')) }));
    expect(everywhere.length).toBeGreaterThan(300);
    const users = (pattern: RegExp) =>
      everywhere
        .filter((f) => pattern.test(f.code))
        .map((f) => f.path)
        .sort();
    expect(users(/\badminReveal\w*Iban\w*\b|\bIBANRevealDTO\b|\biban:reveal\b/)).toEqual([
      `${F}components/iban-reveal.tsx`,
    ]);
    expect(users(/\bmaskIban\b|\biban_snapshot\b/)).toEqual([]);
    // Tam IBAN değeri yalnız girdi formlarında (gövde) ve ödeyenin havale talimatında (Go'nun tek istisnası).
    expect(users(/(?<![A-Z][A-Z_]*)\.(sender_iban|target_iban|refund_iban)\b/)).toEqual(
      [
        `${F}refund-requests/components/refund-request-decision.tsx`,
        `${F}refunds/components/create-refund-form.tsx`,
        `${F}transfers/components/transfer-entry.tsx`,
        `${F}transfers/components/transfer-steps.tsx`,
        // Alıcının iade talebi formu (WEB-024): IBAN'ı alıcı girer, gövdeye girer, sonra yalnız maskeli.
        'features/refund-requests/components/refund-request-form.tsx',
      ].sort(),
    );
    expect(users(/(?<![A-Z][A-Z_]*)\.iban\b(?!_)/)).toEqual(
      [
        `${F}components/iban-reveal.tsx`,
        'features/payees/components/bank-account-form.tsx',
        'features/purchases/components/payment-instructions.tsx',
      ].sort(),
    );
  });

  it('IbanReveal: beş uç tek yerden, önbelleksiz, gerekçe başlığıyla; numara bileşenden çıkmaz', () => {
    const code = file(`${F}components/iban-reveal.tsx`);
    const calls = [
      'adminRevealBankAccountIban(target.id, init)',
      'adminRevealPayoutIban(target.id, init)',
      'adminRevealCollectionAccountIban(target.id, init)',
      'adminRevealIncomingTransferIban(target.id, { field: target.field }, init)',
      'adminRevealRefundIban(target.id, init)',
    ];
    for (const call of calls) expect(code.split(call), call).toHaveLength(2);
    expect(code.match(/\badminReveal\w*Iban\(/g)).toHaveLength(calls.length);
    expect(code).toMatch(/const init = \{ \.\.\.NO_STORE, headers \};/);
    expect(code).toMatch(
      /guard\(\(\) => revealNumber\(target, breakGlassHeaders\(\{ reason \}\)\)\)/,
    );
    // Gerekçe şeması break-glass'ınki (yalnız gerekçe; destek kaydı no bu uçlarda yok).
    expect(code).toMatch(/breakGlassSchema\(\)\.pick\(\{ reason: true \}\)/);
    // Tam numaraya üç erişim: yanıttan alma, ekrana dörderli gruplama, panoya kopyalama. Başka yere akmaz.
    expect(code.match(/\.iban\b(?!_)/g)).toHaveLength(3);
    expect(code).toMatch(/return okData\(await reveal\(target, headers\)\)\.iban;/);
    expect(code).toMatch(/<code>\{grouped\(revealed\.iban\)\}<\/code>/);
    expect(code).toMatch(/navigator\.clipboard\.writeText\(revealed\.iban\)/);
    // Okuma dışa aktarılmaz; yalnız bileşen, hedef tipi, süre ve hata eşlemesi.
    expect(
      [...code.matchAll(/^export (?:const|function|type) (\w+)/gm)].map((m) => m[1]).sort(),
    ).toEqual(['IbanReveal', 'IbanRevealTarget', 'REVEAL_SECONDS', 'revealError'].sort());
    // Süre, el ile gizleme, bfcache ve sökülme.
    expect(code).toMatch(/export const REVEAL_SECONDS = 60;/);
    expect(code).toMatch(/addEventListener\('pagehide', hide\)/);
    expect(code).toMatch(/clearInterval\(timer\)/);
    expect(code).not.toMatch(
      /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams|localStorage|sessionStorage|indexedDB|document\.cookie|console\.|\buse(Query|Mutation|QueryClient)\b|setQueryData|postMessage|sendBeacon|dangerouslySetInnerHTML/,
    );
  });

  it('IbanReveal beş ekranda kendi hedefiyle', () => {
    const screens: [string, RegExp][] = [
      [
        `${F}bank-accounts/components/bank-account-queue.tsx`,
        /<IbanReveal\s+target=\{\{ kind: 'bankAccount', id: a\.bank_account_id \}\}\s+roles=\{roles\}\s*\/>/,
      ],
      [
        'app/[locale]/(admin)/admin/finans/hakedisler/[hakedis]/page.tsx',
        /<IbanReveal\s+target=\{\{ kind: 'payout', id: p\.payout_id \}\}\s+roles=\{ctx\.roles\}\s*\/>/,
      ],
      [
        `${F}collection-accounts/components/collection-accounts.tsx`,
        /<IbanReveal\s+target=\{\{ kind: 'collectionAccount', id: a\.account_id \}\}\s+roles=\{roles\}\s*\/>/,
      ],
      [
        'app/[locale]/(admin)/admin/finans/gelen-havaleler/[havale]/page.tsx',
        /tr\.sender_iban_masked \? \([\s\S]*?kind: 'transfer', id: tr\.transfer_id, field: 'sender'[\s\S]*?tr\.return\.target_iban_masked \? \([\s\S]*?kind: 'transfer', id: tr\.transfer_id, field: 'return_target'/,
      ],
      [
        `${F}refunds/components/refund-card.tsx`,
        /r\.target_iban_masked \? \([\s\S]*?<IbanReveal\s+target=\{\{ kind: 'refund', id: r\.refund_id \}\}\s+roles=\{roles\}\s*\/>/,
      ],
    ];
    for (const [path, pattern] of screens) expect(file(path), path).toMatch(pattern);
    expect(offenders(/<IbanReveal\b/).sort()).toEqual(screens.map(([path]) => path).sort());
  });

  it('alacak tahsilatı: kalem Go’nun açık alacak listesinden seçilir (elle kimlik yok)', () => {
    const collect = file(`${F}transfers/components/collect-action.tsx`);
    expect(collect).toMatch(/adminListPayeeReceivables\(payee\.payee_id\)/);
    expect(collect).toMatch(/<RadioGroup\s+name="order_line_id"/);
    expect(collect).toMatch(/<StepForm\s+key=\{picked\.payee\.payee_id\}/);
    expect(collect).not.toMatch(/<TextField\s+name="order_line_id"/);
    expect(offenders(/\badminCreateReceivableCollection\(/)).toEqual([
      `${F}transfers/components/collect-action.tsx`,
    ]);
  });

  it('IBAN girdileri otomatik doldurmasız', () => {
    const inputs = /<TextField\s+name="(iban|target_iban|sender_iban|refund_iban)"([^>]*)>/g;
    const found = files.flatMap((f) =>
      [...f.code.matchAll(inputs)].map((m) => ({ path: f.path, attrs: m[2]! })),
    );
    expect(found.length).toBeGreaterThanOrEqual(5);
    for (const { path, attrs } of found) expect(attrs, path).toMatch(/autoComplete="off"/);
  });

  it('IBAN’lı kayıt gövdesi Idempotency-Key tutucusuna yalnız özetiyle girer; havale iadesi anahtarsız', () => {
    expect(file(`${F}transfers/components/transfer-steps.tsx`)).toMatch(
      /adminRequestIncomingTransferReturn\(tr\.transfer_id, \{\s*return_reason,\s*reauth: proof,\s*\.\.\.\(target_iban \? \{ target_iban \} : \{\}\),\s*\}\)/,
    );
    const entry = file(`${F}transfers/components/transfer-entry.tsx`);
    expect(entry).toMatch(
      /const headers = keyFor\(await bodyDigest\(body\)\);\s*return okData\(await adminCreateIncomingTransfer\(body, \{ headers \}\)\)/,
    );
    expect(entry).toMatch(/uploads\.begin\(await bodyDigest\(transfer\), \[receipt\]\)/);
    expect(file(`${F}collection-accounts/components/collection-accounts.tsx`)).toMatch(
      /const headers = keyFor\(await bodyDigest\(account\)\);\s*return okData\(\s*await adminCreateCollectionAccount\(\{ \.\.\.account, reauth: proof \}, \{ headers \}\)/,
    );
    const form = strip(
      readFileSync(join(src, 'features/payees/components/bank-account-form.tsx'), 'utf8'),
    );
    expect(form).toMatch(
      /const headers = idempotency\.headers\(await bodyDigest\(command\)\);\s*const body = \{ \.\.\.command, reauth: proof \};/,
    );
    expect(form).toMatch(/adminSubmitBankAccount\(payeeId, body, \{ headers \}\)/);
    expect(form).toMatch(/submitPayeeBankAccount\(orgId, payeeId, body, \{ headers \}\)/);
    expect(form).toMatch(/uploads\.begin\(await bodyDigest\(account\), \[evidence\]\)/);
  });
});

describe('finans yönetimi: imzalı adresler ve dekont', () => {
  it('kanıt ve belge yalnız tıklanınca, önbelleksiz', () => {
    for (const fn of [
      'adminDownloadBankAccountEvidence',
      'adminDownloadLegalPartyDocument',
      'adminDownloadIncomingTransferReceipt',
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

  it('kullanımdan kalkan dekont adresi (receipt_url) okunmaz; dekont yalnız ödenmiş hakedişte', () => {
    expect(offenders(/\breceipt_url\b/)).toEqual([]);
    expect(file(`${F}view.ts`)).toMatch(/hasReceipt: dto\.status === 'paid'/);
    // Dekont düğmesi WEB-012/019'un `PayoutDetails`'i (denetimli `downloadOrgPayoutReceipt`, fin/pad'e açık).
    const page = file('app/[locale]/(admin)/admin/finans/hakedisler/[hakedis]/page.tsx');
    expect(page).toMatch(/<PayoutDetails\s+orgId=\{p\.org_id\}/);
    // Reddedilmiş dekontu yenileme (BE-154): yalnız `ReplacePayoutReceipt`'ten, rol ipucuyla `PayoutDetails`'e girer.
    expect(page).toMatch(/canHint\(ctx\.roles, 'payoutManage'\) \?\s*\(?\s*<ReplacePayoutReceipt/);
    expect(offenders(/\badminReplacePayoutReceipt\b/)).toEqual([
      `${F}payouts/components/replace-receipt.tsx`,
    ]);
  });
});

describe('finans yönetimi: eşleştirme ve dört göz', () => {
  it('tarafın 403’ü bütün finans ekranlarında taraf notu (BE-229, BE-256)', () => {
    expect(file('app/[locale]/(admin)/admin/finans/layout.tsx')).toMatch(
      /<ProblemAudienceProvider audience="party">\{children\}/,
    );
  });

  it('match_confidence yalnız gösterim: sıralama/süzme yok', () => {
    const users = offenders(/\bmatch_confidence\b/).sort();
    expect(users).toEqual(
      [`${F}view.ts`, 'app/[locale]/(admin)/admin/finans/gelen-havaleler/[havale]/page.tsx'].sort(),
    );
    for (const f of files) {
      expect(f.code, f.path).not.toMatch(/\.(sort|filter|find|reduce)\([^)]*match_confidence/);
    }
  });

  it('eşleştirme yalnız formdan; referans kodu ön dolu değil', () => {
    const calls = offenders(/\badminMatchIncomingTransfer\(/);
    expect(calls).toEqual([`${F}transfers/components/transfer-steps.tsx`]);
    const code = file(`${F}transfers/components/transfer-steps.tsx`);
    expect(code).toMatch(/expected_order_no: ''/);
    expect(code).not.toMatch(/expected_order_no:\s*s\.order_no/);
  });

  it('geri alınamaz para adımları açık onay kutusu arkasında', () => {
    const gated: [string, RegExp][] = [
      [
        `${F}refunds/components/refund-card.tsx`,
        /approveWarning[\s\S]*completeWarning[\s\S]*cancelWarning[\s\S]*markFailedWarning/,
      ],
      [`${F}payouts/components/payout-steps.tsx`, /approveWarning[\s\S]*markPaidWarning/],
      [
        `${F}transfers/components/transfer-steps.tsx`,
        /match\b[\s\S]*warning[\s\S]*approveReturnWarning[\s\S]*markReturnedWarning/,
      ],
      [`${F}bank-accounts/components/bank-account-queue.tsx`, /approveWarning[\s\S]*revokeWarning/],
      [`${F}receivables/components/receivable-list.tsx`, /approveWarning/],
      [`${F}orders/components/order-admin-actions.tsx`, /Warning`\)[\s\S]*t\('warning'\)/],
      // Alıcının iade talebi (WEB-024): kabul (iade açılır) ve ret (gerekçe alıcıya aynen) geri alınamaz.
      [
        `${F}refund-requests/components/refund-request-decision.tsx`,
        /acceptWarning[\s\S]*rejectWarning'\), ack: t\('rejectAck'\)/,
      ],
    ];
    for (const [path, pattern] of gated) expect(file(path), path).toMatch(pattern);
    expect(file(`${F}components/step-action.tsx`)).toMatch(
      /warning \? \(\s*<AcknowledgeGate warning=\{warning\.text\} label=\{warning\.ack\}>/,
    );
  });

  it('arama ölçütleri yalnız bellekte', () => {
    for (const path of [
      `${F}transfers/components/transfer-list.tsx`,
      `${F}legal-parties/components/party-list.tsx`,
      `${F}orders/components/order-list.tsx`,
      `${F}payees/components/payee-search.tsx`,
      `${F}transfers/components/collect-action.tsx`,
    ]) {
      expect(file(path), path).not.toMatch(
        /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams|router\.(push|replace)/,
      );
    }
  });
});

describe('finans yönetimi: alıcının iade talebi (WEB-024)', () => {
  const decision = `${F}refund-requests/components/refund-request-decision.tsx`;

  it('karar uçları yalnız karar bileşeninden; kabul anahtarı gerçek gövdeyle; tutar formda yok', () => {
    for (const fn of [
      'adminReviewRefundRequest',
      'adminAcceptRefundRequest',
      'adminRejectRefundRequest',
    ]) {
      expect(offenders(new RegExp(`\\b${fn}\\(`)), fn).toEqual([decision]);
    }
    const code = file(decision);
    expect(code).toMatch(
      /adminAcceptRefundRequest\(r\.refund_request_id, body, \{ headers: keyFor\(body\) \}\)/,
    );
    expect(code).toMatch(/const hint = refundRequestSteps\(r, me\);/);
    expect(code).toMatch(/canHint\(roles, 'refundRequestDecide'\)/);
    expect(code).not.toMatch(/name="amount"|amount:\s*moneyInput/);
    // Hedef IBAN boşsa alıcınınki; doluysa ön denetimli ve otomatik doldurmasız.
    expect(code).toMatch(/trIbanSchema\(ACCEPT\.target_iban\.unwrap\(\)\)/);
  });

  it('ayrıntı: maskeli hedef görünüm modelinden; kabulün açtığı iade RefundCard ile (IBAN gösterme orada)', () => {
    const view = file(`${F}view.ts`);
    expect(view).toMatch(
      /\.\.\.toBuyerRefundRequestView\(dto\),\s*target_iban_masked: dto\.target_iban_masked/,
    );
    expect(view).toMatch(/refund: dto\.refund \? toRefundView\(dto\.refund\) : undefined/);
    expect(file(decision)).toMatch(/<RefundCard\s+refund=\{refund\}/);
  });
});
