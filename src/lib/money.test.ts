import { describe, expect, it } from 'vitest';

import { CreateOfferingBody } from '@/lib/api/generated/zod/catalog/catalog.zod';
import { CreateOrderRefundRequestBody } from '@/lib/api/generated/zod/payments/payments.zod';

import {
  formatMoney,
  formatRateBp,
  kurusToDecimal,
  moneyInputSchema,
  moneyInputValue,
  parseMoneyInput,
} from './money';

// Intl'in para biçimi boşluk olarak U+00A0 kullanabilir; karşılaştırmada normalleştir.
const norm = (s: string) => s.replace(/ /g, ' ');

describe('para biçimi (kuruş tamsayısı → tr-TR TRY)', () => {
  it('kuruş basamak işlemiyle ondalığa çevrilir (kayan nokta yok)', () => {
    expect(kurusToDecimal(0)).toBe('0.00');
    expect(kurusToDecimal(5)).toBe('0.05');
    expect(kurusToDecimal(99)).toBe('0.99');
    expect(kurusToDecimal(100)).toBe('1.00');
    expect(kurusToDecimal(123456)).toBe('1234.56');
    expect(kurusToDecimal(-5)).toBe('-0.05');
    // 2^53 − 1: kayan noktada /100 yuvarlanırdı; basamak işlemi tam.
    expect(kurusToDecimal(Number.MAX_SAFE_INTEGER)).toBe('90071992547409.91');
  });

  it('tr-TR + TRY, her dilde aynı biçim', () => {
    expect(norm(formatMoney(1200000))).toBe('₺12.000,00');
    expect(norm(formatMoney(1080000, 'TRY'))).toBe('₺10.800,00');
    expect(norm(formatMoney(5))).toBe('₺0,05');
    expect(norm(formatMoney(-1999))).toBe('-₺19,99');
    expect(norm(formatMoney(Number.MAX_SAFE_INTEGER))).toBe('₺90.071.992.547.409,91');
  });

  it('kuruş tamsayısı olmayan değer biçimlenmez (yanlış tutar gösterilmez)', () => {
    expect(() => formatMoney(12.5)).toThrow(RangeError);
    expect(() => formatMoney(Number.NaN)).toThrow(RangeError);
    expect(() => formatMoney(2 ** 53)).toThrow(RangeError);
  });

  it('KDV oranı baz puandan', () => {
    expect(formatRateBp(2000)).toBe('%20');
    expect(formatRateBp(1000)).toBe('%10');
    expect(formatRateBp(125)).toBe('%1,25');
    expect(formatRateBp(0)).toBe('%0');
    expect(() => formatRateBp(-1)).toThrow(RangeError);
  });
});

describe('fiyat girdisi (TL metni → kuruş)', () => {
  it('kabul edilen biçimler', () => {
    expect(parseMoneyInput('10000')).toBe(1000000);
    expect(parseMoneyInput('10000,5')).toBe(1000050);
    expect(parseMoneyInput('10000,50')).toBe(1000050);
    expect(parseMoneyInput('10000.50')).toBe(1000050);
    expect(parseMoneyInput('10.000,50')).toBe(1000050);
    expect(parseMoneyInput('1.234.567')).toBe(123456700);
    expect(parseMoneyInput(' ₺ 1 250,99 ')).toBe(125099);
    expect(parseMoneyInput('250 TL')).toBe(25000);
    expect(parseMoneyInput('0,01')).toBe(1);
    expect(parseMoneyInput('007')).toBe(700);
  });

  it('belirsiz ya da biçim dışı girdi reddedilir', () => {
    for (const bad of [
      '',
      'abc',
      '1,250.50',
      '10,505',
      '1.2345',
      '-5',
      '1e3',
      '10.000.50',
      '12,',
    ]) {
      expect(parseMoneyInput(bad), bad).toBeUndefined();
    }
  });

  it('kuruş → girdi değeri ve geri dönüş', () => {
    expect(moneyInputValue(1000000)).toBe('10000');
    expect(moneyInputValue(1000050)).toBe('10000,50');
    expect(moneyInputValue(7)).toBe('0,07');
    expect(moneyInputValue(undefined)).toBe('');
    for (const amount of [1, 99, 100, 1000050, 100000000000]) {
      expect(parseMoneyInput(moneyInputValue(amount))).toBe(amount);
    }
  });

  it('şema sözleşmenin sınırını uygular (en az 1 kuruş, en çok 1 milyar TL)', () => {
    const schema = moneyInputSchema(CreateOfferingBody.shape.unit_price_amount);
    expect(schema.parse('10.000,50')).toBe(1000050);
    expect(schema.safeParse('0').success).toBe(false);
    expect(schema.safeParse('1000000000,01').success).toBe(false);
    expect(schema.safeParse('1000000000').success).toBe(true);
    const bad = schema.safeParse('12abc');
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe('forms.errors.format');
  });

  it('Go’nun üst sınırı (WEB-024): yalnız karşılaştırma, aşan girdi verilen anahtarla reddedilir', () => {
    const limit = { max: 125050, message: 'refundRequests.form.amountTooBig' };
    const schema = moneyInputSchema(CreateOrderRefundRequestBody.shape.amount, limit);
    expect(schema.parse('1.250,50')).toBe(125050);
    expect(schema.parse('0,01')).toBe(1);
    const over = schema.safeParse('1250,51');
    expect(over.success).toBe(false);
    expect(over.error?.issues[0]?.message).toBe(limit.message);
    // Sözleşmenin kuralı önce: sıfır tutar sözleşmeden düşer.
    expect(schema.safeParse('0').success).toBe(false);
    expect(schema.safeParse('abc').error?.issues[0]?.message).toBe('forms.errors.format');
    // Sınırsız şema eskisi gibi; kuruş olmayan sınır kabul edilmez.
    expect(moneyInputSchema(CreateOrderRefundRequestBody.shape.amount).parse('99999')).toBe(
      9999900,
    );
    expect(() =>
      moneyInputSchema(CreateOrderRefundRequestBody.shape.amount, { max: 1.5, message: 'x' }),
    ).toThrow(RangeError);
  });
});
