import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Finans yönetiminin para/IBAN/dört göz kuralları (WEB-017; kaynak taraması, `commerce-architecture.test.ts` ve
 * `admin/kvkk.test.ts` deseni). Kapsam `features/admin/finance/**` ve `app/[locale]/(admin)/admin/finans/**`:
 * - Tam IBAN alanlarına (`iban`, `iban_snapshot`, `sender_iban`, `target_iban`, `refund_iban`) değer olarak yalnız
 *   görünüm eşlemesi (`view.ts`: maskeleyip düşürür) ve IBAN girdisi olan formlar erişir; ekranda yalnız maskeli değer.
 * - IBAN girdileri otomatik doldurmasız; isteğe bağlı anahtarlı uçta IBAN'lı gövde `Idempotency-Key` almaz.
 * - İmzalı adresler (banka hesabı kanıtı, hukuki taraf belgesi) yalnız tıklanınca `openSignedDownload` + `NO_STORE`;
 *   kullanımdan kalkan dekont alanı (`receipt_url`) hiç okunmaz (dekont `PayoutDetails` → `downloadOrgPayoutReceipt`).
 * - `match_confidence` yalnız gösterim: sıralama/süzme/otomatik eşleştirme yok, referans kodu formda ön dolu değil.
 * - Havale, taraf ve sipariş aramaları yalnız bileşen belleğinde (yönlendirici/URL API'si yok).
 * - Geri alınamaz para adımları açık onay kutusu (`warning` → `AcknowledgeGate`) arkasında.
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

  it('tam IBAN alanına değer olarak yalnız eşleme ve IBAN girdili formlar erişir', () => {
    // `C.iban`, `MATCH.refund_iban` … sözleşme şemasıdır (değer değil).
    const access = /(?<![A-Z][A-Z_]*)\.(iban|iban_snapshot|sender_iban|target_iban|refund_iban)\b/;
    expect(offenders(access).sort()).toEqual(
      [
        `${F}refunds/components/create-refund-form.tsx`,
        `${F}transfers/components/transfer-entry.tsx`,
        `${F}transfers/components/transfer-steps.tsx`,
        `${F}view.ts`,
      ].sort(),
    );
    // Eşleme tam değeri yalnız maskelemek için okur.
    const view = file(`${F}view.ts`);
    for (const field of ['iban', 'iban_snapshot', 'sender_iban', 'target_iban']) {
      expect(view).not.toMatch(new RegExp(`\\b${field}:\\s*(dto|r)\\.${field}\\b`));
    }
    expect(view).toMatch(/iban_masked: maskIban\(dto\.iban\)/);
    expect(view).toMatch(/sender_iban_masked: masked\(dto\.sender_iban\)/);
  });

  it('IBAN girdileri otomatik doldurmasız', () => {
    const inputs = /<TextField\s+name="(iban|target_iban|sender_iban|refund_iban)"([^>]*)>/g;
    const found = files.flatMap((f) =>
      [...f.code.matchAll(inputs)].map((m) => ({ path: f.path, attrs: m[2]! })),
    );
    expect(found.length).toBeGreaterThanOrEqual(5);
    for (const { path, attrs } of found) expect(attrs, path).toMatch(/autoComplete="off"/);
  });

  it('isteğe bağlı anahtarlı uçta IBAN’lı gövde Idempotency-Key almaz', () => {
    expect(file(`${F}transfers/components/transfer-steps.tsx`)).toMatch(
      /adminRequestIncomingTransferReturn\(tr\.transfer_id, \{\s*return_reason,\s*reauth: proof,\s*\.\.\.\(target_iban \? \{ target_iban \} : \{\}\),\s*\}\)/,
    );
    expect(file(`${F}transfers/components/transfer-entry.tsx`)).toMatch(
      /adminCreateIncomingTransfer\(body\)\)/,
    );
    expect(file(`${F}collection-accounts/components/collection-accounts.tsx`)).toMatch(
      /adminCreateCollectionAccount\(\{ \.\.\.values, legal_party_id: platformPartyId \}\)/,
    );
  });
});

describe('finans yönetimi: imzalı adresler ve dekont', () => {
  it('kanıt ve belge yalnız tıklanınca, önbelleksiz', () => {
    for (const fn of ['adminDownloadBankAccountEvidence', 'adminDownloadLegalPartyDocument']) {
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
    expect(file('app/[locale]/(admin)/admin/finans/hakedisler/[hakedis]/page.tsx')).toMatch(
      /<PayoutDetails orgId=\{p\.org_id\}/,
    );
  });
});

describe('finans yönetimi: eşleştirme ve dört göz', () => {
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
    ]) {
      expect(file(path), path).not.toMatch(
        /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams|router\.(push|replace)/,
      );
    }
  });
});
