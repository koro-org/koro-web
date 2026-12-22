import { describe, expect, it } from 'vitest';

import {
  createOrderBodyLinesItemQuantityMax,
  createOrderBodyLinesMax,
} from '@/lib/api/generated/zod/orders/orders.zod';

import {
  CART_MAX_LINES,
  CART_QUANTITY_MAX,
  CART_QUANTITY_MIN,
  type Cart,
  EMPTY_CART,
  findLine,
  putLine,
  removeLine,
  setLineQuantity,
} from './model';
import {
  CART_QUANTITY_ERROR,
  cartOrderLinesSchema,
  cartQuantitySchema,
  toOrderLineInputs,
} from './order-schema';

const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const line = (n: number, quantity = '1') => ({ offeringId: id(n), quantity, title: `Teklif ${n}` });

function filled(count: number): Cart {
  let cart: Cart = EMPTY_CART;
  for (let n = 1; n <= count; n++) {
    const next = putLine(cart, line(n));
    if (next === 'full') throw new Error('dolu');
    cart = next;
  }
  return cart;
}

describe('sepet modeli (WEB-023)', () => {
  it('sınırlar sözleşmeden: en çok 20 satır, adet 1–1000', () => {
    expect(CART_MAX_LINES).toBe(createOrderBodyLinesMax);
    expect(CART_MAX_LINES).toBe(20);
    expect(CART_QUANTITY_MAX).toBe(createOrderBodyLinesItemQuantityMax);
    expect([CART_QUANTITY_MIN, CART_QUANTITY_MAX]).toEqual([1, 1000]);
  });

  it('teklif başına tek satır: yeniden koymak satırı yerinde günceller, sıra korunur', () => {
    const cart = filled(3);
    const next = putLine(cart, line(2, '5'));
    expect(next).not.toBe('full');
    const lines = (next as Cart).lines;
    expect(lines.map((l) => l.offeringId)).toEqual([id(1), id(2), id(3)]);
    expect(findLine(next as Cart, id(2))?.quantity).toBe('5');
  });

  it('dolu sepete yeni teklif girmez; sepetteki teklif yine güncellenir', () => {
    const cart = filled(CART_MAX_LINES);
    expect(putLine(cart, line(99))).toBe('full');
    expect(putLine(cart, line(1, '2'))).not.toBe('full');
  });

  it('adet ve çıkarma; değişiklik yoksa aynı nesne (gereksiz çizim yok)', () => {
    const cart = filled(2);
    expect(setLineQuantity(cart, id(1), '1')).toBe(cart);
    expect(setLineQuantity(cart, id(9), '3')).toBe(cart);
    expect(findLine(setLineQuantity(cart, id(1), '3'), id(1))?.quantity).toBe('3');
    expect(removeLine(cart, id(9))).toBe(cart);
    expect(removeLine(cart, id(1)).lines.map((l) => l.offeringId)).toEqual([id(2)]);
  });

  it('adet metni: tam sayı ve sözleşme aralığı; her hata tek ileti', () => {
    expect(cartQuantitySchema.parse('2')).toBe(2);
    expect(cartQuantitySchema.parse(' 1000 ')).toBe(1000);
    expect(cartQuantitySchema.parse('007')).toBe(7);
    for (const bad of ['', '0', '1001', '2.5', '-1', 'abc', '1e2', '99999999999']) {
      const result = cartQuantitySchema.safeParse(bad);
      expect(result.success, bad).toBe(false);
      expect(result.error?.issues.map((i) => i.message)).toEqual([CART_QUANTITY_ERROR]);
    }
  });

  it('gönderim satırları sepet sırasıyla, sözleşmenin şemasından geçer', () => {
    const cart = filled(2);
    const inputs = toOrderLineInputs(setLineQuantity(cart, id(2), '4'));
    expect(inputs).toEqual([
      { offering_id: id(1), quantity: '1' },
      { offering_id: id(2), quantity: '4' },
    ]);
    expect(cartOrderLinesSchema.parse(inputs)).toEqual([
      { offering_id: id(1), quantity: 1 },
      { offering_id: id(2), quantity: 4 },
    ]);
    // Boş sepet ve geçersiz kimlik sözleşmede reddedilir; satırın hatası satırın yolunda.
    expect(cartOrderLinesSchema.safeParse([]).success).toBe(false);
    expect(
      cartOrderLinesSchema.safeParse([{ offering_id: 'x', quantity: '1' }]).error?.issues[0]?.path,
    ).toEqual([0, 'offering_id']);
    expect(
      cartOrderLinesSchema.safeParse([...inputs, { offering_id: id(3), quantity: '0' }]).error
        ?.issues[0]?.path,
    ).toEqual([2, 'quantity']);
  });
});
