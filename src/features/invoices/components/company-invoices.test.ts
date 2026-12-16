import { describe, expect, it } from 'vitest';

import { invoicePdfState } from './company-invoices';

describe('şirketin fatura tablosu: PDF sütunu (WEB-114)', () => {
  it('yalnız kesilmiş ve taranmış PDF indirilir; kesilip belgesi gelmeyen "Hazırlanıyor", gerisi "Yok"', () => {
    expect(invoicePdfState({ status: 'issued', has_pdf: true, pdf_file_state: 'clean' })).toBe(
      'download',
    );
    expect(invoicePdfState({ status: 'issued', has_pdf: true })).toBe('download');
    expect(invoicePdfState({ status: 'issued', has_pdf: true, pdf_file_state: 'pending' })).toBe(
      'preparing',
    );
    expect(invoicePdfState({ status: 'issued', has_pdf: false })).toBe('preparing');
    expect(invoicePdfState({ status: 'planned', has_pdf: false })).toBe('none');
    expect(invoicePdfState({ status: 'cancelled', has_pdf: true })).toBe('none');
  });
});
