import { describe, expect, it } from 'vitest';

import {
  AUDIT_ACTION_RULE,
  ORDER_KEY_RULE,
  ORDER_LINES_RULE,
} from './generated/contract-rules';
import {
  queryOrgAuditEventsBodyActionMax,
  queryOrgAuditEventsBodyActionRegExp,
} from './generated/zod/audit/audit.zod';
import {
  CreateOrderBody,
  createOrderBodyLinesItemQuantityMax,
  createOrderBodyLinesMax,
  createOrderHeaderIdempotencyKeyMax,
  createOrderHeaderIdempotencyKeyMin,
  createOrderHeaderIdempotencyKeyRegExp,
  QuoteOrderBody,
} from './generated/zod/orders/orders.zod';

/**
 * Panel kabuğunun zod'suz okuduğu sınırlar (WEB-218; `scripts/gen-contract.mjs`) istek şemalarınınkiyle aynıdır: ikisi
 * de sözleşmeden üretilir, yanlış uçtan ya da alandan okunursa burada düşer.
 */
describe('contract-rules', () => {
  it('sipariş satırları createOrder ve quoteOrder şemalarıyla aynı', () => {
    const { quantity } = CreateOrderBody.shape.lines.element.shape;
    expect(ORDER_LINES_RULE).toEqual({
      max_lines: createOrderBodyLinesMax,
      quantity_min: quantity.minValue,
      quantity_max: createOrderBodyLinesItemQuantityMax,
    });
    const line = (n: number) => ({
      offering_id: '0190a000-0000-7000-8000-0000000000f1',
      quantity: n,
    });
    for (const body of [CreateOrderBody, QuoteOrderBody]) {
      const lines = body.shape.lines;
      const ok = (value: unknown) => lines.safeParse(value).success;
      const { max_lines, quantity_min, quantity_max } = ORDER_LINES_RULE;
      expect(ok(Array.from({ length: max_lines }, () => line(quantity_min)))).toBe(true);
      expect(ok(Array.from({ length: max_lines + 1 }, () => line(quantity_min)))).toBe(false);
      expect([quantity_min - 1, quantity_max, quantity_max + 1].map((n) => ok([line(n)]))).toEqual([
        false,
        true,
        false,
      ]);
    }
  });

  it('sipariş anahtarı createOrder başlığıyla aynı', () => {
    expect(ORDER_KEY_RULE).toEqual({
      min: createOrderHeaderIdempotencyKeyMin,
      max: createOrderHeaderIdempotencyKeyMax,
      pattern: createOrderHeaderIdempotencyKeyRegExp.source,
    });
  });

  it('denetim eylem adı queryOrgAuditEvents ile aynı', () => {
    expect(AUDIT_ACTION_RULE).toEqual({
      max: queryOrgAuditEventsBodyActionMax,
      pattern: queryOrgAuditEventsBodyActionRegExp.source,
    });
  });
});
