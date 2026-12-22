import { ORDER_LINES_RULE } from '@/lib/api/generated/contract-rules';

/**
 * Şirket sepeti (WEB-023; Q-25/Q-28) — saf model, birim testli.
 *
 * - Sepet `createOrder` gövdesinin `lines[]`'ıdır (BE-131: sunucuda sepet yok). Teklif başına tek satır (Go aynı teklifi
 *   iki satırda 422 ile reddeder; aynı teklif yeniden eklenince satırın adedi yerinde değişir), en çok
 *   `CART_MAX_LINES` satır, adet sınırları sözleşmeden.
 * - Sepette **tutar yok**: yalnız teklif kimliği, kullanıcının yazdığı adet metni ve görünen ad (katalogdaki teklif
 *   başlığı; kişisel veri değil). Birim fiyat sepet sayfasında Go'dan taze okunur, kesin tutar yalnız `createOrder`
 *   yanıtındadır; istemci toplam hesaplamaz.
 * - Adet, kullanıcının yazdığı metin olarak tutulur ve gönderimde doğrulanır: ekrandaki değer ile gönderilen değer
 *   ayrışamaz (geçersiz metin sessizce eski adede dönmez, gönderimi durdurur).
 * - Sepet kutusu panel kabuğunda, yani her sayfadadır: model, kayıt (`stored.ts`) ve depo (`store.ts`) zod içe aktarmaz
 *   (WEB-218; `client-messages.test.ts`). Formun ve gönderimin şemaları `order-schema.ts`'te.
 */
export const CART_MAX_LINES = ORDER_LINES_RULE.max_lines;
export const CART_QUANTITY_MIN = ORDER_LINES_RULE.quantity_min;
export const CART_QUANTITY_MAX = ORDER_LINES_RULE.quantity_max;

export type CartLine = {
  offeringId: string;
  /** Kullanıcının yazdığı adet (ham metin); gönderimde `cartQuantitySchema` ile sayıya çevrilir. */
  quantity: string;
  /** Teklifin katalogdaki başlığı (yalnız gösterim; Go sipariş kalemine kendi başlık kopyasını yazar). */
  title: string;
};

export type Cart = { readonly lines: readonly CartLine[] };

export const EMPTY_CART: Cart = { lines: [] };

export function findLine(cart: Cart, offeringId: string): CartLine | undefined {
  return cart.lines.find((l) => l.offeringId === offeringId);
}

/**
 * Teklifi sepete koyar: sepette varsa satır yerinde güncellenir (sıra korunur), yoksa sona eklenir. Sepet doluysa
 * (`CART_MAX_LINES`) yeni teklif eklenmez: `'full'`.
 */
export function putLine(cart: Cart, line: CartLine): Cart | 'full' {
  if (findLine(cart, line.offeringId)) {
    return { lines: cart.lines.map((l) => (l.offeringId === line.offeringId ? line : l)) };
  }
  if (cart.lines.length >= CART_MAX_LINES) return 'full';
  return { lines: [...cart.lines, line] };
}

export function setLineQuantity(cart: Cart, offeringId: string, quantity: string): Cart {
  const line = findLine(cart, offeringId);
  if (!line || line.quantity === quantity) return cart;
  return { lines: cart.lines.map((l) => (l === line ? { ...l, quantity } : l)) };
}

export function removeLine(cart: Cart, offeringId: string): Cart {
  if (!findLine(cart, offeringId)) return cart;
  return { lines: cart.lines.filter((l) => l.offeringId !== offeringId) };
}
