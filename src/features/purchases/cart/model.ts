import { z } from 'zod';

import {
  CreateOrderBody,
  createOrderBodyLinesItemQuantityMax,
  createOrderBodyLinesMax,
} from '@/lib/api/generated/zod/orders/orders.zod';

/**
 * Şirket sepeti (WEB-023; Q-25/Q-28) — saf model, birim testli.
 *
 * - Sepet `createOrder` gövdesinin `lines[]`'ıdır (BE-131: sunucuda sepet yok). Teklif başına tek satır (Go aynı teklifi
 *   iki satırda 422 ile reddeder; aynı teklif yeniden eklenince satırın adedi yerinde değişir), en çok
 *   `createOrderBodyLinesMax` satır, adet sınırları sözleşmeden.
 * - Sepette **tutar yok**: yalnız teklif kimliği, kullanıcının yazdığı adet metni ve görünen ad (katalogdaki teklif
 *   başlığı; kişisel veri değil). Birim fiyat sepet sayfasında Go'dan taze okunur, kesin tutar yalnız `createOrder`
 *   yanıtındadır; istemci toplam hesaplamaz.
 * - Adet, kullanıcının yazdığı metin olarak tutulur ve gönderimde doğrulanır: ekrandaki değer ile gönderilen değer
 *   ayrışamaz (geçersiz metin sessizce eski adede dönmez, gönderimi durdurur).
 */
export const CART_MAX_LINES = createOrderBodyLinesMax;
export const CART_QUANTITY_MAX = createOrderBodyLinesItemQuantityMax;

const LINE = CreateOrderBody.shape.lines.element.shape;
export const CART_QUANTITY_MIN = LINE.quantity.minValue ?? 1;

/** Geçersiz adedin iletisi (çeviri anahtarı; sınırlar satırın ipucunda sözleşmeden yazılır). */
export const CART_QUANTITY_ERROR = 'purchases.cart.quantityInvalid';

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

/**
 * Adet girdisi: tam sayı metni (boşluk kırpılır, yalnız rakam) → sayı → sözleşmenin kuralı (`OrderLineBody.quantity`,
 * tamsayı 1–1000; kural kopyası yok). Her hata tek ileti (`CART_QUANTITY_ERROR`): "çok kısa/uzun" gibi genel metinler
 * adet için anlamsız.
 */
export const cartQuantitySchema = z.string().transform((text, ctx): number => {
  const digits = text.trim();
  const parsed = LINE.quantity.safeParse(/^\d{1,9}$/.test(digits) ? Number(digits) : Number.NaN);
  if (!parsed.success) {
    ctx.addIssue({ code: 'custom', message: CART_QUANTITY_ERROR });
    return z.NEVER;
  }
  return parsed.data;
});

/**
 * Sepetin gönderim satırları: her satırın adedi `cartQuantitySchema`'dan geçer, ardından bütün dizi sözleşmenin
 * `lines` şemasından (teklif kimliği uuid, 1–20 satır). Satır hatası `lines.<i>.quantity` yolunda kalır (sepet satırı).
 */
export const cartOrderLinesSchema = z
  .array(z.object({ offering_id: z.string(), quantity: cartQuantitySchema }))
  .pipe(CreateOrderBody.shape.lines);

export type CartOrderLineInput = z.input<typeof cartOrderLinesSchema>[number];

/** Sepetin form değeri (gönderilecek gövdenin ham hâli; satır sırası sepet sırası). */
export function toOrderLineInputs(cart: Cart): CartOrderLineInput[] {
  return cart.lines.map((l) => ({ offering_id: l.offeringId, quantity: l.quantity }));
}
