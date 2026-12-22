import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Sepetin para ve durum kuralları (WEB-023; kaynak taraması; genel tutar aritmetiği yasağı
 * `commerce-architecture.test.ts`'te):
 * - `createOrder` bütün `src/`'te yalnız sepetin sipariş bileşeninden, bir kez, gövdeye bağlı `Idempotency-Key` ile
 *   (tek kalemli ikinci bir satın alma yolu yok).
 * - Sepet durumu (model + depo) tutar taşımaz ve biçimlemez; adrese, yönlendiriciye, sekmeler arası kanala yazılmaz.
 *   Tarayıcı deposu yalnız `state.ts`'te ve yalnız `sessionStorage` (Q-30, WEB-028; kayıt şeması `store.test.ts`).
 * - Sepet bileşenlerinde toplam yok: dizi toplama (`.reduce(`) ve adetle çarpma yok.
 * - Önizleme (WEB-025, BE-136): `quoteOrder` bütün `src/`'te yalnız `cart/quote.ts`'ten, bir kez, ham fonksiyonla
 *   (`NO_STORE` + iptal sinyali; TanStack önbelleği ve `Idempotency-Key` yok), bekleme süresinden sonra; önizleme de
 *   tarayıcı deposuna/adrese yazılmaz. Sepet sayfası teklifi satır başına okumaz (`getOffering` yok).
 */
const src = fileURLToPath(new URL('../../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ['generated', 'test'].includes(entry.name) ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const files = sources(src).map((path) => ({
  path: relative(src, path),
  code: strip(readFileSync(path, 'utf8')),
}));

const CHECKOUT = 'features/purchases/components/cart-checkout.tsx';
const STATE = [
  'features/purchases/cart/model.ts',
  'features/purchases/cart/state.ts',
  'features/purchases/cart/store.ts',
  'features/purchases/cart/stored.ts',
];
const QUOTE = 'features/purchases/cart/quote.ts';
const CART_UI = [
  CHECKOUT,
  QUOTE,
  'features/purchases/components/cart-quote.tsx',
  'features/purchases/components/amounts.tsx',
  'features/purchases/components/add-to-cart.tsx',
  'features/org/components/org-cart-button.tsx',
  'features/purchases/components/placed-orders.tsx',
];

const file = (path: string) => {
  const found = files.find((f) => f.path === path);
  if (!found) throw new Error(`${path} yok`);
  return found.code;
};

describe('sepet: para ve durum', () => {
  it('createOrder yalnız sepetten, bir kez, sepete bağlı Idempotency-Key ile', () => {
    expect(files.filter(({ code }) => /\bcreateOrder\(/.test(code)).map((f) => f.path)).toEqual([
      CHECKOUT,
    ]);
    const code = file(CHECKOUT);
    expect(code.match(/\bcreateOrder\(/g)).toHaveLength(1);
    expect(code).toMatch(/createOrder\(orgId, body, \{ headers: idempotency\.headers\(body\) \}\)/);
    // Başarıda anahtar ve sepet birlikte sıfırlanır.
    expect(code).toMatch(/onSuccess=\{\(result\) => \{\s*idempotency\.reset\(\);\s*clear\(\);/);
  });

  it('sepet durumu tutar taşımaz, adrese yazılmaz; depo yalnız state.ts’te sessionStorage, tek yazım store.ts’te', () => {
    for (const path of STATE) {
      const code = file(path);
      expect(code, path).not.toMatch(/_amount|\bprice\b|formatMoney|@\/lib\/money/);
      expect(code, path).not.toMatch(
        /localStorage|indexedDB|document\.cookie|\bhistory\.|\blocation\.|URLSearchParams|\buseRouter\b|\buseSearchParams\b|postMessage|BroadcastChannel/,
      );
    }
    expect(file(STATE[0]!)).not.toMatch(/sessionStorage/);
    // Depoya tek yazım yeri: şemadan geçen kayıt (`StoredCart`).
    expect(file(STATE[1]!)).not.toMatch(/\.setItem\(/);
    const store = file(STATE[2]!);
    expect(store.match(/\.setItem\(/g)).toHaveLength(1);
    expect(store).toMatch(/const record: StoredCart = \{/);
  });

  it('quoteOrder yalnız önizleme kancasından: bir kez, ham, önbelleksiz, iptal edilebilir, gecikmeli', () => {
    expect(files.filter(({ code }) => /\bquoteOrder\(/.test(code)).map((f) => f.path)).toEqual([
      QUOTE,
    ]);
    const code = file(QUOTE);
    expect(code.match(/\bquoteOrder\(/g)).toHaveLength(1);
    expect(code).toMatch(
      /quoteOrder\(orgId, body, \{ \.\.\.NO_STORE, signal: controller\.signal \}\)/,
    );
    expect(code).toMatch(/setTimeout\([\s\S]*QUOTE_DELAY_MS\)/);
    expect(code).not.toMatch(/useQuoteOrder|useMutation|Idempotency|idempotency/);
    expect(code).not.toMatch(
      /localStorage|sessionStorage|indexedDB|document\.cookie|\bhistory\.|\blocation\.|URLSearchParams|\buseRouter\b/,
    );
    // Yanıtı alınmış gövde yeniden istenmez.
    expect(code).toMatch(/answered\.current === key\) return;/);
  });

  it('sepet sayfası teklifi satır başına okumaz', () => {
    expect(file(CHECKOUT)).not.toMatch(/\bgetOffering\b/);
  });

  it('sepet bileşenlerinde toplam ve satır tutarı hesaplanmaz', () => {
    for (const path of CART_UI) {
      const code = file(path);
      expect(code, path).not.toMatch(/\.reduce\(/);
      expect(code, path).not.toMatch(/quantity\s*\*|\*\s*[\w.]*quantity/);
    }
  });
});
