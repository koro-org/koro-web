import { describe, expect, it } from 'vitest';

import { getListOrgRefundRequestsUrl } from '@/lib/api/generated/endpoints/payments/payments';
import type { RefundOptionDTO, RefundRequestDTO } from '@/lib/api/generated/model';
import {
  FULL_IBAN,
  MASKED_IBAN as MASKED,
  refundOptionDto,
  refundRequestDto,
  RR_ID as ID,
  RR_USER as USER,
} from '@/test/fixtures/refund-requests';

import {
  buyerRefundFilter,
  canAskRefund,
  isWaitingRefundRequest,
  offersRefundRequest,
  REFUND_REQUEST_STATUSES,
  toBuyerRefundRequestView,
  toRefundOptionView,
  toRefundRequestRow,
  toSellerRefundRequestView,
} from './model';

/** Go yanlışlıkla fazladan alan döndürse bile izin listesi düşürür. */
const leaked = (dto: RefundRequestDTO) =>
  ({ ...dto, target_iban: FULL_IBAN, reviewed_by: USER, refund_id: ID }) as RefundRequestDTO;

describe('iade talebi görünüm modelleri (izin listesi)', () => {
  it('satıcı görünümü: alıcının IBAN’ı ve kullanıcısı yok (Go gönderse bile)', () => {
    const view = toSellerRefundRequestView(leaked(refundRequestDto()));
    expect(view).not.toHaveProperty('target_iban_masked');
    expect(view).not.toHaveProperty('requested_by');
    expect(view).not.toHaveProperty('reviewed_by');
    expect(view).not.toHaveProperty('refund_id');
    expect(JSON.stringify(view)).not.toContain('TR33');
    expect(view.explanation).toContain('Stant kurulmadı');
    expect(view.amount).toBe(125050);
  });

  it('alıcı görünümü: Go’nun maskeli IBAN’ı aynen ve talebi açan; tam IBAN ve personel alanı yok', () => {
    const view = toBuyerRefundRequestView(leaked(refundRequestDto()));
    expect(view.target_iban_masked).toBe(MASKED);
    expect(view.requested_by).toBe(USER);
    expect(JSON.stringify(view)).not.toContain(FULL_IBAN);
    expect(view).not.toHaveProperty('reviewed_by');
    expect(view).not.toHaveProperty('refund_id');
  });

  it('liste satırı: açıklama, IBAN ve kullanıcı yok', () => {
    const row = toRefundRequestRow(leaked(refundRequestDto()));
    expect(row).not.toHaveProperty('explanation');
    expect(row).not.toHaveProperty('target_iban_masked');
    expect(row).not.toHaveProperty('requested_by');
    expect(Object.keys(row).sort()).toEqual(
      [
        'refund_request_id',
        'order_id',
        'order_no',
        'line_title',
        'buyer_name',
        'seller_name',
        'amount',
        'currency',
        'reason',
        'status',
        'requested_at',
        'has_evidence',
        // BE-154b: kanıt dosyasının durumu (liste notu).
        'evidence_file_state',
      ].sort(),
    );
  });

  it('kalem seçeneği Go’nun tutarı, süresi ve engeliyle aynen', () => {
    const dto = refundOptionDto({
      refundable_amount: 99000,
      request_deadline: '2026-11-25T08:00:00Z',
    });
    expect(toRefundOptionView({ ...dto, extra: 'x' } as RefundOptionDTO)).toEqual(dto);
  });
});

describe('iade talebi kuralları (ipucu; karar Go’da)', () => {
  it('bekleyen talep: open ve in_review', () => {
    expect(REFUND_REQUEST_STATUSES).toEqual([
      'open',
      'in_review',
      'accepted',
      'rejected',
      'withdrawn',
    ]);
    expect(REFUND_REQUEST_STATUSES.filter(isWaitingRefundRequest)).toEqual(['open', 'in_review']);
  });

  it('alıcının sekmeleri: Açık bekleyenler, Sonuçlanan üç durum tekrarlı parametreyle (BE-243)', () => {
    const url = (tab?: 'acik' | 'sonuclanan') =>
      getListOrgRefundRequestsUrl('o', buyerRefundFilter(tab)).split('?')[1];
    expect(url()).toBeUndefined();
    expect(url('acik')).toBe('pending=true');
    expect(url('sonuclanan')).toBe('status=accepted&status=rejected&status=withdrawn');
  });

  it('sipariş ayrıntısının bağlantısı yalnız ödenmiş sipariş durumlarında', () => {
    for (const status of ['paid', 'in_fulfilment', 'completed', 'disputed', 'partially_refunded']) {
      expect(offersRefundRequest(status), status).toBe(true);
    }
    for (const status of ['awaiting_payment', 'cancelled', 'expired', 'refunded']) {
      expect(offersRefundRequest(status), status).toBe(false);
    }
  });

  it('form yalnız Go uygun dediğinde ve tutar kaldığında açılır', () => {
    expect(canAskRefund({ eligible: true, refundable_amount: 1 })).toBe(true);
    expect(canAskRefund({ eligible: true, refundable_amount: 0 })).toBe(false);
    expect(canAskRefund({ eligible: false, refundable_amount: 5000 })).toBe(false);
  });
});
