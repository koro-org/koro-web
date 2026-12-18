import {
  ListOrgRefundRequestsStatusItem,
  type ListOrgRefundRequestsParams,
  type OrderDTOStatus,
  type RefundOptionDTO,
  type RefundRequestDTO,
} from '@/lib/api/generated/model';

/**
 * Alıcının iade talebi (Q-26/Q-29, BE-132; WEB-024) saf kuralları ve görünüm modelleri (birim testli). Talep alıcı
 * şirketin yöneticisinden gelir (kalem başına, siparişin ödenmiş kalemi), finansın kuyruğuna düşer; kabul edilirse aynı
 * işlemde iade kaydı açılır ve iade akışının dört gözüne girer (WEB-017).
 *
 * - **Tutar istemcide hesaplanmaz:** talep edilebilecek tutar (`refundable_amount`), süre (`request_deadline`: teslim +
 *   talep penceresi, teslim edilmemiş kalemde yok) ve engel nedeni (`blocked_reason`) Go'nun alanlarıdır; burada yalnız
 *   aktarılır. Biçim `lib/money.ts`.
 * - **İzin listesi:** ekrana ve istemci bileşenlerine yalnız buradaki alanlar gider (Go yeni alan eklerse kendiliğinden
 *   sızmaz). Satıcı görünümünde alıcının IBAN'ı ve talep eden kullanıcısı yoktur (Go göndermez; eşleme de taşımaz).
 *   Liste satırı açıklama ve IBAN taşımaz; açıklama yalnız ayrıntıda (kişisel veri içerebilir).
 * - Tam IBAN hiçbir yanıtta yok: Go yalnız maskeli değeri (`target_iban_masked`) döndürür, web yeniden maskelemez.
 */
export const REFUND_REQUEST_STATUSES = Object.values(ListOrgRefundRequestsStatusItem);

/** Alıcının İadeler sekmeleri (koro-design `iadeler.html`: Tümü · Açık · Sonuçlanan) → Go süzgeci (BE-243). */
export const BUYER_REFUND_TABS = {
  acik: { pending: true },
  sonuclanan: { status: ['accepted', 'rejected', 'withdrawn'] },
} as const satisfies Record<string, { pending: true } | { status: readonly RefundRequestStatus[] }>;
export type BuyerRefundTab = keyof typeof BUYER_REFUND_TABS;
export const BUYER_REFUND_TAB_KEYS = Object.keys(BUYER_REFUND_TABS) as BuyerRefundTab[];

export function buyerRefundFilter(
  tab: BuyerRefundTab | undefined,
): Pick<ListOrgRefundRequestsParams, 'pending' | 'status'> {
  if (tab === 'acik') return { ...BUYER_REFUND_TABS.acik };
  return tab ? { status: [...BUYER_REFUND_TABS[tab].status] } : {};
}

export type RefundRequestStatus = RefundRequestDTO['status'];

/** Karar bekleyen talep (`open`, `in_review`): alıcı geri çekebilir, finans karar verir. */
export function isWaitingRefundRequest(status: RefundRequestStatus): boolean {
  return status === 'open' || status === 'in_review';
}

/**
 * İade talebi açılabilen sipariş durumları (04 §2.16 `createOrderRefundRequest`; Go 409 döner). Yalnız sipariş
 * ayrıntısındaki bağlantının ipucudur: kalem başına karar `listOrderRefundRequests`'in `eligible`/`blocked_reason`'ı.
 */
export const REFUNDABLE_ORDER_STATUSES = [
  'paid',
  'in_fulfilment',
  'completed',
  'disputed',
  'partially_refunded',
] as const satisfies readonly OrderDTOStatus[];

export function offersRefundRequest(status: string): boolean {
  return (REFUNDABLE_ORDER_STATUSES as readonly string[]).includes(status);
}

/** Talebin herkese (alıcı, satıcı, personel) gösterilen alanları. */
type CommonFields =
  | 'refund_request_id'
  | 'order_id'
  | 'order_no'
  | 'order_line_id'
  | 'line_title'
  | 'org_id'
  | 'buyer_name'
  | 'seller_org_id'
  | 'seller_name'
  | 'amount'
  | 'currency'
  | 'reason'
  | 'explanation'
  | 'has_evidence'
  | 'evidence_file_state'
  | 'status'
  | 'requested_at'
  | 'reviewed_at'
  | 'decided_at'
  | 'rejection_reason'
  | 'withdrawn_at'
  | 'refund_status';

export type SellerRefundRequestView = Pick<RefundRequestDTO, CommonFields>;

function common(dto: RefundRequestDTO): SellerRefundRequestView {
  return {
    refund_request_id: dto.refund_request_id,
    order_id: dto.order_id,
    order_no: dto.order_no,
    order_line_id: dto.order_line_id,
    line_title: dto.line_title,
    org_id: dto.org_id,
    buyer_name: dto.buyer_name,
    seller_org_id: dto.seller_org_id,
    seller_name: dto.seller_name,
    amount: dto.amount,
    currency: dto.currency,
    reason: dto.reason,
    explanation: dto.explanation,
    has_evidence: dto.has_evidence,
    evidence_file_state: dto.evidence_file_state,
    status: dto.status,
    requested_at: dto.requested_at,
    reviewed_at: dto.reviewed_at,
    decided_at: dto.decided_at,
    rejection_reason: dto.rejection_reason,
    withdrawn_at: dto.withdrawn_at,
    refund_status: dto.refund_status,
  };
}

/** Satıcı görünümü: alıcının IBAN'ı ve kullanıcısı yok (Go göndermese de eşleme taşımaz). */
export function toSellerRefundRequestView(dto: RefundRequestDTO): SellerRefundRequestView {
  return common(dto);
}

/** Alıcı görünümü: + iadenin gideceği hesap (maskeli, Go'nun) ve talebi açan yönetici. */
export type BuyerRefundRequestView = SellerRefundRequestView &
  Pick<RefundRequestDTO, 'target_iban_masked' | 'requested_by'>;

export function toBuyerRefundRequestView(dto: RefundRequestDTO): BuyerRefundRequestView {
  return {
    ...common(dto),
    target_iban_masked: dto.target_iban_masked,
    requested_by: dto.requested_by,
  };
}

/** Liste satırı: açıklama, IBAN ve kullanıcı kimlikleri yok (ayrıntı sayfasında). */
export type RefundRequestRow = Pick<
  RefundRequestDTO,
  | 'refund_request_id'
  | 'order_id'
  | 'order_no'
  | 'line_title'
  | 'buyer_name'
  | 'seller_name'
  | 'amount'
  | 'currency'
  | 'reason'
  | 'status'
  | 'requested_at'
  | 'has_evidence'
  | 'evidence_file_state'
>;

export function toRefundRequestRow(dto: RefundRequestDTO): RefundRequestRow {
  return {
    refund_request_id: dto.refund_request_id,
    order_id: dto.order_id,
    order_no: dto.order_no,
    line_title: dto.line_title,
    buyer_name: dto.buyer_name,
    seller_name: dto.seller_name,
    amount: dto.amount,
    currency: dto.currency,
    reason: dto.reason,
    status: dto.status,
    requested_at: dto.requested_at,
    has_evidence: dto.has_evidence,
    evidence_file_state: dto.evidence_file_state,
  };
}

/** Siparişin kalem seçeneği (`listOrderRefundRequests.lines[]`): Go'nun tutarı, süresi ve engel nedeni. */
/** İadeler listesinde "talebin gönderildi" bandının işareti (yan paneldeki form başarıyla gönderilince; WEB-114). */
export const SENT_PARAM = 'gonderildi';
/** İadeler listesinde yan panelin sipariş ön seçimi (sipariş ayrıntısındaki "İade talebi oluştur"; UUID). */
export const ORDER_PARAM = 'siparis';
/** Ön seçili kalem (`order_line_id`, UUID). */
export const LINE_PARAM = 'kalem';

export type RefundOptionView = Pick<
  RefundOptionDTO,
  | 'order_line_id'
  | 'title'
  | 'seller_org_id'
  | 'refundable_amount'
  | 'request_deadline'
  | 'open_refund_request_id'
  | 'eligible'
  | 'blocked_reason'
>;

export function toRefundOptionView(dto: RefundOptionDTO): RefundOptionView {
  return {
    order_line_id: dto.order_line_id,
    title: dto.title,
    seller_org_id: dto.seller_org_id,
    refundable_amount: dto.refundable_amount,
    request_deadline: dto.request_deadline,
    open_refund_request_id: dto.open_refund_request_id,
    eligible: dto.eligible,
    blocked_reason: dto.blocked_reason,
  };
}

/**
 * Formun açılıp açılmayacağı: Go'nun `eligible`'ı ve sıfırdan büyük tutar (yalnız karşılaştırma). Engelli kalemde
 * neden (`blocked_reason`) yazılır; karar her istekte yine Go'nun.
 */
export function canAskRefund(option: Pick<RefundOptionView, 'eligible' | 'refundable_amount'>) {
  return option.eligible && option.refundable_amount > 0;
}
