import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { checkTaxId, compactTaxId, isTaxIdFormat, taxIdBody, type TaxIdValues } from './tax-id';

function issues(values: TaxIdValues, options: Parameters<typeof checkTaxId>[2]) {
  const schema = z
    .object({ tax_id_kind: z.string(), tax_no: z.string(), tckn: z.string() })
    .superRefine((v, ctx) => checkTaxId(v, ctx, options));
  const result = schema.safeParse({ tax_no: '', tckn: '', ...values });
  return result.success ? [] : result.error.issues.map((i) => [i.path.join('.'), i.message]);
}

describe('vergi kimliği (BE-165, WEB-054)', () => {
  it('ayırıcılar atılır; yalnız biçim denetlenir (10 / 11 rakam)', () => {
    expect(compactTaxId(' 123.456 78-90 ')).toBe('1234567890');
    expect(isTaxIdFormat('vkn', '123.456.78.90')).toBe(true);
    expect(isTaxIdFormat('vkn', '123456789')).toBe(false);
    expect(isTaxIdFormat('vkn', '12345678901')).toBe(false);
    expect(isTaxIdFormat('tckn', '100 000 001 46')).toBe(true);
    expect(isTaxIdFormat('tckn', '1000000014a')).toBe(false);
  });

  it('kayıtta seçilen türün numarası zorunlu; öteki türün girdisi denetlenmez', () => {
    expect(issues({ tax_id_kind: 'vkn' }, { required: true })).toEqual([
      ['tax_no', 'forms.errors.required'],
    ]);
    expect(issues({ tax_id_kind: 'tckn', tax_no: 'x' }, { required: true })).toEqual([
      ['tckn', 'forms.errors.required'],
    ]);
    expect(issues({ tax_id_kind: 'vkn', tax_no: '12' }, { required: true })).toEqual([
      ['tax_no', 'company.taxId.vknFormat'],
    ]);
    expect(issues({ tax_id_kind: '' }, { required: true })).toEqual([
      ['tax_id_kind', 'forms.errors.choose'],
    ]);
  });

  it('düzenlemede boş = değişmez; tür değişince numara gerekir; kimliği olmayan şirket serbest', () => {
    expect(issues({ tax_id_kind: 'vkn' }, { required: false, currentKind: 'vkn' })).toEqual([]);
    expect(issues({ tax_id_kind: 'vkn' }, { required: false, currentKind: 'tckn' })).toEqual([
      ['tax_no', 'forms.errors.required'],
    ]);
    expect(issues({ tax_id_kind: 'vkn' }, { required: false })).toEqual([]);
  });

  it('gövdeye yalnız seçilen türün sadeleşmiş numarası girer', () => {
    expect(taxIdBody({ tax_id_kind: 'vkn', tax_no: '123 456 7890', tckn: '10000000146' })).toEqual({
      tax_no: '1234567890',
    });
    expect(taxIdBody({ tax_id_kind: 'tckn', tax_no: '1234567890', tckn: '10000000146' })).toEqual({
      tckn: '10000000146',
    });
    expect(taxIdBody({ tax_id_kind: 'vkn', tax_no: '' })).toEqual({});
    expect(taxIdBody({ tax_id_kind: 'x', tax_no: '1234567890' })).toEqual({});
  });
});
