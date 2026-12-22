import { ORDER_KEY_RULE } from '@/lib/api/generated/contract-rules';

import { CART_MAX_LINES } from './model';

/**
 * Sekme deposundaki sepet kaydı (WEB-028, WEB-030) ve denetimi. Kaydı panel kabuğundaki sepet kutusu her sayfada okur;
 * denetim bu yüzden zod'suz, elle yazılıdır (WEB-218). `stored.test.ts` aynı kaydın zod şemasıyla aynı sonucu verdiğini
 * gösterir: kural değişince ikisi birlikte değişir.
 */
export type StoredCart = {
  user_id: string;
  lines: { offering_id: string; quantity: string; title: string }[];
  /** Sonucu onaylanmamış sipariş denemesi: `Idempotency-Key` ve bağlı olduğu gövde. */
  attempt?: { key: string; body: string } | undefined;
};

const QUANTITY_MAX = 16;
const TITLE_MAX = 500;
const ATTEMPT_BODY_MAX = 20_000;

/** `z.uuid()` ile aynı biçim: RFC 9562 sürüm ve varyantı, ya da boş/dolu kimlik. */
const UUID =
  /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12})$/;
const KEY = new RegExp(ORDER_KEY_RULE.pattern);

/** Düz nesne ve yalnız bilinen alanlar (fazla alan → kayıt geçersiz); eksik alanı alanın kendi denetimi yakalar. */
function fields(value: unknown, known: readonly string[]): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  if (Object.keys(value).some((key) => !known.includes(key))) return undefined;
  return value as Record<string, unknown>;
}

const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** En çok `max` karakter (zod gibi kod noktası sayılır: emoji bir karakterdir). */
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && (value.length <= max || [...value].length <= max);

function parseLine(value: unknown): StoredCart['lines'][number] | undefined {
  const line = fields(value, ['offering_id', 'quantity', 'title']);
  if (!line) return undefined;
  const { offering_id, quantity, title } = line;
  if (!isUuid(offering_id) || !isText(quantity, QUANTITY_MAX) || !isText(title, TITLE_MAX)) {
    return undefined;
  }
  return { offering_id, quantity, title };
}

function parseAttempt(value: unknown): StoredCart['attempt'] {
  const attempt = fields(value, ['key', 'body']);
  if (!attempt) return undefined;
  const { key, body } = attempt;
  if (!isText(key, ORDER_KEY_RULE.max) || key.length < ORDER_KEY_RULE.min || !KEY.test(key)) {
    return undefined;
  }
  return isText(body, ATTEMPT_BODY_MAX) ? { key, body } : undefined;
}

/** Depodan okunan değer geçerli bir sepet kaydıysa kayıt, değilse `undefined`; tek bozuk alan bütün kaydı düşürür. */
export function parseStoredCart(value: unknown): StoredCart | undefined {
  const cart = fields(value, ['user_id', 'lines', 'attempt']);
  if (!cart || !isUuid(cart.user_id) || !Array.isArray(cart.lines)) return undefined;
  if (cart.lines.length < 1 || cart.lines.length > CART_MAX_LINES) return undefined;
  const lines: StoredCart['lines'] = [];
  for (const item of cart.lines) {
    const line = parseLine(item);
    if (!line) return undefined;
    lines.push(line);
  }
  if (cart.attempt === undefined) return { user_id: cart.user_id, lines };
  const attempt = parseAttempt(cart.attempt);
  return attempt && { user_id: cart.user_id, lines, attempt };
}
