import { z } from 'zod';

import { FORM_ERROR_KEYS } from './forms/zod-messages';

/**
 * Para gösterimi ve tutar girdisi (WEB-012; kulüp ticaret paneli, şirket paneli WEB-013 de kullanır). Saf; birim testli.
 *
 * Kurallar (backend 06 H-6, 04 §C):
 * - **Tutar hesabı istemcide yapılmaz.** Fiyat, KDV, tevkifat, komisyon, satıcı payı, bakiye, ödeme tutarı her zaman
 *   Go'nun alanıdır (`*_amount`); burada yalnız biçimlenir. Toplama, çarpma, yüzde alma yok.
 * - Tutarlar **kuruş tamsayısıdır** (int64). Kayan noktalı sayıya hiç çevrilmez: kuruş → ondalık metin dönüşümü
 *   basamak işlemiyle yapılır, `Intl.NumberFormat` ondalık metni tam değer olarak biçimler (ES2023 `format(string)`).
 * - Biçim her dilde `tr-TR` + TRY (`₺1.234,56`): para birimi Türk lirası, gösterim karışmasın.
 * - Tutar URL'ye, loga, önbelleğe konmaz (bu modül yalnız metin üretir).
 * - Satıcının fiyat girdisi (TL metni) kuruş tamsayısına yine basamak işlemiyle çevrilir; sınırlar sözleşmeden.
 */
export const MONEY_LOCALE = 'tr-TR';
export const DEFAULT_CURRENCY = 'TRY';

const currencyFormats = new Map<string, Intl.NumberFormat>();

function currencyFormat(currency: string): Intl.NumberFormat {
  let nf = currencyFormats.get(currency);
  if (!nf) {
    nf = new Intl.NumberFormat(MONEY_LOCALE, { style: 'currency', currency });
    currencyFormats.set(currency, nf);
  }
  return nf;
}

const percentFormat = new Intl.NumberFormat(MONEY_LOCALE, {
  style: 'percent',
  maximumFractionDigits: 2,
});

/** Kuruş tamsayısı mı (Go int64'ün JS'de tam gösterilebilen aralığı). Değilse biçimlenmez: yanlış tutar gösterilmez. */
function assertKurus(amount: number): void {
  if (!Number.isSafeInteger(amount)) throw new RangeError('money: kuruş tamsayısı bekleniyor');
}

/** Kuruş → tam ondalık metin (`123456` → `"1234.56"`, `-5` → `"-0.05"`); kayan nokta yok. */
export function kurusToDecimal(amount: number): `${number}` {
  assertKurus(amount);
  const digits = String(Math.abs(amount)).padStart(3, '0');
  const sign = amount < 0 ? '-' : '';
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}` as `${number}`;
}

/** Kuruş tutarı → `₺1.234,56` (Go'nun alanı; hesap yok). `currency` Go'nun DTO'sundan (v1'de yalnız TRY). */
export function formatMoney(amount: number, currency: string = DEFAULT_CURRENCY): string {
  return currencyFormat(currency).format(kurusToDecimal(amount));
}

/**
 * Mikro dolar (Go `*_usd_micros`, toplama harcaması ve tavanı; BE-231) → `$12,40`, tam dolarda `$50`. Hesap yok:
 * mikro → ondalık metin basamak işlemiyle, kuruşa yuvarlama yalnız biçimde (`Intl`, ondalık metin).
 */
const usdFormat = new Intl.NumberFormat(MONEY_LOCALE, {
  style: 'currency',
  currency: 'USD',
  trailingZeroDisplay: 'stripIfInteger',
});

export function formatUsdMicros(micros: number): string {
  if (!Number.isSafeInteger(micros))
    throw new RangeError('money: mikro dolar tamsayısı bekleniyor');
  const digits = String(Math.abs(micros)).padStart(7, '0');
  const sign = micros < 0 ? '-' : '';
  return usdFormat.format(`${sign}${digits.slice(0, -6)}.${digits.slice(-6)}` as `${number}`);
}

/** Baz puan (Go `vat_rate_bp`, 2000 = %20) → `%20`; basamak işlemiyle, kayan nokta yok. */
export function formatRateBp(bp: number): string {
  if (!Number.isSafeInteger(bp) || bp < 0) throw new RangeError('money: baz puan bekleniyor');
  const digits = String(bp).padStart(5, '0');
  return percentFormat.format(`${digits.slice(0, -4)}.${digits.slice(-4)}` as `${number}`);
}

/**
 * Satıcının TL girdisi → kuruş tamsayısı (`"1.250,50"` → `125050`); biçim dışıysa `undefined`. Kabul edilen biçimler:
 * `1250`, `1250,5`, `1250,50`, `1250.50` (tek ondalık ayırıcı, en çok iki basamak) ve Türkçe binlik gruplu
 * `1.250,50`. Boşluk ve `₺`/`TL` atılır. Belirsiz biçim (`1,250.50`) kabul edilmez: yanlış tutar sessizce geçmesin.
 */
const PLAIN = /^(\d+)(?:[.,](\d{1,2}))?$/;
const GROUPED = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/;

export function parseMoneyInput(raw: string): number | undefined {
  const text = raw.replace(/[\s ]/g, '').replace(/^(₺|TL)|(₺|TL)$/i, '');
  const match = PLAIN.exec(text) ?? GROUPED.exec(text);
  if (!match) return undefined;
  const lira = match[1]!.replace(/\./g, '').replace(/^0+(?=\d)/, '');
  const kurus = (match[2] ?? '').padEnd(2, '0');
  const amount = Number(`${lira}${kurus}`);
  return Number.isSafeInteger(amount) ? amount : undefined;
}

/** Kuruş → fiyat girdisinin değeri (`125050` → `"1250,50"`, `100000` → `"1000"`); düzenleme formunun başlangıcı. */
export function moneyInputValue(amount: number | undefined): string {
  if (amount === undefined) return '';
  const [lira, kurus] = kurusToDecimal(amount).split('.') as [string, string];
  return kurus === '00' ? lira : `${lira},${kurus}`;
}

/**
 * Tutar girdisinin Go'dan gelen üst sınırı (WEB-024; ör. iade talebinde kalemin `refundable_amount`'u, kuruş). Sınır
 * istemcide hesaplanmaz, yalnız karşılaştırılır; aşan girdi `message` çeviri anahtarıyla reddedilir. Yetkili denetim
 * yine Go'dadır (ör. 422 `orders.refund_exceeds_paid`).
 */
export type MoneyLimit = { max: number; message: string };

/**
 * Fiyat alanının Zod şeması: TL metni → kuruş tamsayısı, ardından sözleşmenin kuralı (`contract`, ör.
 * `CreateOfferingBody.shape.unit_price_amount`: tamsayı, en az 1, en çok 1 milyar TL) ve varsa Go'nun üst sınırı
 * (`limit`). Boş girdi zorunlu alan hatası.
 */
export function moneyInputSchema<T extends z.ZodType<number, number>>(
  contract: T,
  limit?: MoneyLimit,
) {
  if (limit) assertKurus(limit.max);
  return z
    .string()
    .min(1)
    .transform((value, ctx): number => {
      const amount = parseMoneyInput(value);
      if (amount === undefined) {
        ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.format });
        return z.NEVER;
      }
      return amount;
    })
    .pipe(contract)
    .refine((amount) => limit === undefined || amount <= limit.max, {
      message: limit?.message ?? FORM_ERROR_KEYS.invalid,
    });
}
