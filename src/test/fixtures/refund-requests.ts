import type { RefundOptionDTO, RefundRequestDTO } from '@/lib/api/generated/model';

/** İade talebi testlerinin örnekleri (WEB-024; gerçek kişi verisi yok, IBAN örnekleri geçerli test numaraları). */
export const RR_ID = '0190a000-0000-7000-8000-0000000000e1';
export const RR_ORDER = '0190a000-0000-7000-8000-0000000000e2';
export const RR_LINE = '0190a000-0000-7000-8000-0000000000e3';
export const RR_COMPANY = '0190a000-0000-7000-8000-00000000c001';
export const RR_SELLER = '0190a000-0000-7000-8000-00000000c002';
export const RR_USER = '0190a000-0000-7000-8000-0000000000a1';
export const FULL_IBAN = 'TR330006100519786457841326';
export const MASKED_IBAN = 'TR33 **** **** **** **** 8413 26';

export const refundRequestDto = (over: Partial<RefundRequestDTO> = {}): RefundRequestDTO => ({
  refund_request_id: RR_ID,
  order_id: RR_ORDER,
  order_no: 'KR7Q2M9TXA',
  order_line_id: RR_LINE,
  line_title: 'Bahar Şenliği Stant Paketi',
  org_id: RR_COMPANY,
  buyer_name: 'Örnek Teknoloji A.Ş.',
  seller_org_id: RR_SELLER,
  seller_name: 'Robotik Kulübü',
  amount: 125050,
  currency: 'TRY',
  reason: 'not_fulfilled',
  explanation: 'Stant kurulmadı, etkinlik günü alan boştu.',
  has_evidence: true,
  status: 'open',
  requested_at: '2026-10-26T08:00:00Z',
  requested_by: RR_USER,
  target_iban_masked: MASKED_IBAN,
  ...over,
});

export const refundOptionDto = (over: Partial<RefundOptionDTO> = {}): RefundOptionDTO => ({
  order_line_id: RR_LINE,
  title: 'Bahar Şenliği Stant Paketi',
  seller_org_id: RR_SELLER,
  refundable_amount: 125050,
  eligible: true,
  ...over,
});
