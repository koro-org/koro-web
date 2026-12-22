import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { CART_MAX_LINES } from './model';
import { parseStoredCart, type StoredCart } from './stored';

/**
 * Elle yazılı kayıt denetimi (`parseStoredCart`) ile kaydın zod şeması aynı sonucu verir (WEB-218). Şema WEB-028'den beri
 * depodaki kaydı denetleyen şemadır; kural bilerek değişirse burada ve `stored.ts`'te birlikte değişir. Her örnek JSON
 * metni olarak okunur: depodan gelen de odur.
 */
const schema = z.strictObject({
  user_id: z.uuid(),
  lines: z
    .array(
      z.strictObject({
        offering_id: z.uuid(),
        quantity: z.string().max(16),
        title: z.string().max(500),
      }),
    )
    .min(1)
    .max(CART_MAX_LINES),
  attempt: z
    .strictObject({
      key: z.string().regex(/^[A-Za-z0-9_-]{8,255}$/),
      body: z.string().max(20_000),
    })
    .optional(),
}) satisfies z.ZodType<StoredCart>;

const ID = '0190a000-0000-7000-8000-0000000000f1';
const LINE = { offering_id: ID, quantity: '2', title: 'Kariyer günü standı' };
const ATTEMPT = { key: 'key-1-abcdef', body: '{"lines":[]}' };
const FULL = { user_id: ID, lines: [LINE, { ...LINE, title: '' }], attempt: ATTEMPT };
const { attempt: _attempt, ...PLAIN } = FULL;

type Case = [name: string, value: unknown, valid?: boolean];
const inLine = (change: object) => ({ ...FULL, lines: [LINE, { ...LINE, ...change }] });
const inAttempt = (change: object) => ({ ...FULL, attempt: { ...ATTEMPT, ...change } });
const drop = (value: object, key: string) =>
  Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));
const lines = (count: number) => ({ ...PLAIN, lines: Array.from({ length: count }, () => LINE) });

const WRONG_TYPES = [null, true, 0, 12, '', 'x', [], ['x'], {}, { a: 1 }];
/** Alanı `put` ile yerine koyar: her alana her yanlış tür. */
const PLACES: Record<string, (value: unknown) => unknown> = {
  kayıt: (value) => value,
  user_id: (value) => ({ ...FULL, user_id: value }),
  lines: (value) => ({ ...FULL, lines: value }),
  satır: (value) => ({ ...FULL, lines: [LINE, value] }),
  offering_id: (value) => inLine({ offering_id: value }),
  quantity: (value) => inLine({ quantity: value }),
  title: (value) => inLine({ title: value }),
  attempt: (value) => ({ ...FULL, attempt: value }),
  key: (value) => inAttempt({ key: value }),
  body: (value) => inAttempt({ body: value }),
};

const UUIDS: [string, boolean][] = [
  [ID, true],
  [ID.toUpperCase(), true],
  ['00000000-0000-0000-0000-000000000000', true],
  ['ffffffff-ffff-ffff-ffff-ffffffffffff', true],
  ['FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF', false],
  ['0190a000-0000-0000-8000-0000000000f1', false], // sürüm 0
  ['0190a000-0000-9000-8000-0000000000f1', false], // sürüm 9
  ['0190a000-0000-7000-c000-0000000000f1', false], // varyant
  ['0190a00000007000800000000000000f1', false],
  [`${ID}0`, false],
  [` ${ID}`, false],
  [`${ID}\n`, false],
  [`${ID.slice(0, -1)}g`, false],
];

const CASES: Case[] = [
  ['tam kayıt', FULL, true],
  ['denemesiz kayıt', PLAIN, true],
  ['alan sırası farklı', { attempt: ATTEMPT, lines: [LINE], user_id: ID }, true],
  // Eksik alan
  ...['user_id', 'lines'].map((key): Case => [`eksik ${key}`, drop(FULL, key), false]),
  ...Object.keys(LINE).map((key): Case => {
    return [`satırda eksik ${key}`, { ...FULL, lines: [drop(LINE, key)] }, false];
  }),
  ...Object.keys(ATTEMPT).map((key): Case => {
    return [`denemede eksik ${key}`, { ...FULL, attempt: drop(ATTEMPT, key) }, false];
  }),
  // Fazla alan
  ['fazla alan', { ...FULL, currency: 'TRY' }, false],
  ['satırda fazla alan', inLine({ unit_price_amount: 100 }), false],
  ['denemede fazla alan', inAttempt({ at: 1 }), false],
  ['fazla alan boş değerli', { ...FULL, extra: null }, false],
  // Satır sayısı
  ['satırsız', lines(0), false],
  ['en çok satır', lines(CART_MAX_LINES), true],
  ['bir fazla satır', lines(CART_MAX_LINES + 1), false],
  // Kimlik biçimleri
  ...UUIDS.flatMap(([id, valid]): Case[] => [
    [`user_id ${JSON.stringify(id)}`, { ...FULL, user_id: id }, valid],
    [`offering_id ${JSON.stringify(id)}`, inLine({ offering_id: id }), valid],
  ]),
  // Uzunluklar; emoji bir karakter sayılır
  ...(
    [
      ['quantity', 16, inLine],
      ['title', 500, inLine],
      ['body', 20_000, inAttempt],
    ] as const
  ).flatMap(([key, max, put]): Case[] => [
    [`${key} sınırda`, put({ [key]: 'a'.repeat(max) }), true],
    [`${key} sınırı aşar`, put({ [key]: 'a'.repeat(max + 1) }), false],
    [`${key} emojiyle sınırda`, put({ [key]: '🎓'.repeat(max) }), true],
    [`${key} emojiyle sınırı aşar`, put({ [key]: '🎓'.repeat(max + 1) }), false],
    [`${key} tek kalmış vekil karakterle`, put({ [key]: `${'🎓'.repeat(max - 1)}\ud83c` }), true],
  ]),
  // Anahtar
  ['anahtar 7', inAttempt({ key: 'a'.repeat(7) }), false],
  ['anahtar 8', inAttempt({ key: 'a'.repeat(8) }), true],
  ['anahtar 255', inAttempt({ key: 'a'.repeat(255) }), true],
  ['anahtar 256', inAttempt({ key: 'a'.repeat(256) }), false],
  ...['key 1 abcdef', 'anahtar-ğ-1', 'key-1-abcdef\n', 'key.1.abcdef', '🎓🎓🎓🎓🎓🎓🎓🎓'].map(
    (key): Case => [`anahtar ${JSON.stringify(key)}`, inAttempt({ key }), false],
  ),
  // Yanlış tür: sonucu şema söyler
  ...Object.entries(PLACES).flatMap(([place, put]) =>
    WRONG_TYPES.map((value): Case => [`${place} = ${JSON.stringify(value)}`, put(value)]),
  ),
];

function compare(json: string, valid?: boolean) {
  const expected = schema.safeParse(JSON.parse(json));
  if (valid !== undefined) expect(expected.success, 'şema').toBe(valid);
  expect(parseStoredCart(JSON.parse(json))).toEqual(expected.data);
  return expected.success;
}

describe('parseStoredCart (WEB-218)', () => {
  it.each(CASES)('%s: zod şemasıyla aynı sonuç', (_, value, valid) => {
    compare(JSON.stringify(value), valid);
  });

  it('JSON metnindeki `__proto__` fazla alandır', () => {
    const json = JSON.stringify(FULL);
    compare(json.replace('{', '{"__proto__":{},'), false);
    compare(json.replace('{"offering_id"', '{"__proto__":{},"offering_id"'), false);
    compare(json.replace('{"key"', '{"__proto__":{},"key"'), false);
  });

  it('üç bozukluk birlikte: her birleşimde aynı sonuç', () => {
    const users = [ID, ID.toUpperCase(), 'x', 1, undefined];
    const carts = [[LINE], [LINE, drop(LINE, 'title')], [{ ...LINE, quantity: 2 }], [], 'x'];
    const tries = [ATTEMPT, undefined, null, { ...ATTEMPT, key: 'kısa' }, drop(ATTEMPT, 'body')];
    const results = users.flatMap((user_id) =>
      carts.flatMap((cart) =>
        tries.map((attempt) => compare(JSON.stringify({ user_id, lines: cart, attempt }))),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(4); // iki geçerli kimlik × denemeli, denemesiz
  });
});
