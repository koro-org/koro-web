import { z } from 'zod';

import { CreateOrderBody } from '@/lib/api/generated/zod/orders/orders.zod';

import type { Cart } from './model';

/**
 * Sepet formunun ve gönderiminin şemaları (WEB-023; birim testli). Zod taşıdığı için `model.ts`'ten ayrıdır: yalnız
 * paket ve sepet sayfaları içe aktarır, panel kabuğu değil (WEB-218).
 */
const LINE = CreateOrderBody.shape.lines.element.shape;

/** Geçersiz adedin iletisi (çeviri anahtarı; sınırlar satırın ipucunda sözleşmeden yazılır). */
export const CART_QUANTITY_ERROR = 'purchases.cart.quantityInvalid';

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
