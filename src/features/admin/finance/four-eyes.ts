import { awaitsReverification, invoicePdfReplaceable } from '@/features/invoices/model';
import type {
  BankAccountAdminDTO,
  CollectionAccountDTO,
  DocumentDTO,
  IncomingTransferDTO,
  InvoiceAdminDTO,
  PayoutAdminDTO,
  ReceivableCollectionDTO,
  RefundDTO,
  RefundRequestDTO,
} from '@/lib/api/generated/model';

/**
 * Finans akışlarının dört göz **gösterim** kuralları (03 §6.1; WEB-017; saf, birim testli). Ayrılığı Go zorlar (403
 * `authz.four_eyes_violation`, DB CHECK'leri); burada yalnız satırda hangi adımın düğmesinin çizileceği ve adımın kimi
 * beklediği hesaplanır: **başlatanın (ve varsa 1. gözün) onay düğmesi yoktur**, yerine "ikinci bir finans yöneticisi
 * bekleniyor" yazılır. Kimlik alanı eksikse (eski satır) düğme gösterilir, karar Go'nundur. Rol ipucu (kim hangi
 * adımı yapabilir) ayrıca `ADMIN_ACTIONS`'tan gelir; bu modül durum + kimlik kuralıdır.
 */
export type Waiting =
  'ownRequest' | 'ownVerification' | 'ownEvidence' | 'secondEye' | 'ownBuyerRequest';

export type StepHint<S extends string> = { steps: S[]; waiting?: Waiting };

const mine = (by: string | undefined, me: string) => by !== undefined && by === me;

/**
 * İade (BE-043/068): `requested` → başka bir fin onaylar; talep eden yalnız geri çeker (ret ucu). `approved` →
 * herhangi bir fin EFT'yi kaydeder (dekont + banka ref.); tamamlanmadan iptal / başarısız kapatma talep edenden farklı
 * bir fin ister (R + gerekçe).
 */
export type RefundStep = 'approve' | 'reject' | 'withdraw' | 'complete' | 'cancel' | 'markFailed';

export function refundSteps(
  r: Pick<RefundDTO, 'status' | 'requested_by'>,
  me: string,
): StepHint<RefundStep> {
  const own = mine(r.requested_by, me);
  switch (r.status) {
    case 'requested':
      return own
        ? { steps: ['withdraw'], waiting: 'ownRequest' }
        : { steps: ['approve', 'reject'] };
    case 'approved':
      return own
        ? { steps: ['complete'], waiting: 'secondEye' }
        : { steps: ['complete', 'cancel', 'markFailed'] };
    default:
      return { steps: [] };
  }
}

/**
 * Alıcının iade talebi (Q-26/Q-29, BE-132; WEB-024): `open` → incelemeye al, kabul et ya da reddet; `in_review` → kabul
 * ya da ret. Karar finans ve platform yöneticisinindir (rol ipucu `ADMIN_ACTIONS.refundRequestDecide`). **Talebi açan
 * kişi** (finansçı aynı zamanda alıcı şirketin yöneticisiyse) hiçbir adımı göremez: Go 403 `authz.four_eyes_violation`
 * ve DB CHECK'leriyle zorlar, burada düğme yerine kararı başkasının vereceği yazılır. Kabul aynı işlemde iade kaydı
 * açar; o iadenin onayı ayrıca iade akışının dört gözündedir (`refundSteps`).
 */
export type RefundRequestStep = 'review' | 'accept' | 'reject';

export function refundRequestSteps(
  r: Pick<RefundRequestDTO, 'status' | 'requested_by'>,
  me: string,
): StepHint<RefundRequestStep> {
  if (r.status !== 'open' && r.status !== 'in_review') return { steps: [] };
  if (mine(r.requested_by, me)) return { steps: [], waiting: 'ownBuyerRequest' };
  return { steps: r.status === 'open' ? ['review', 'accept', 'reject'] : ['accept', 'reject'] };
}

/**
 * Hakediş ödemesi (BE-044): `pending_approval` → oluşturan değil başka bir fin onaylar; oluşturan iptal edebilir.
 * `approved` → EFT sonrası herhangi bir fin `mark_paid` (dekont + banka ref.), başarısız ya da iptal.
 */
export type PayoutStep = 'approve' | 'cancel' | 'markPaid' | 'markFailed';

export function payoutSteps(
  p: Pick<PayoutAdminDTO, 'status' | 'created_by'>,
  me: string,
): StepHint<PayoutStep> {
  switch (p.status) {
    case 'pending_approval':
      return mine(p.created_by, me)
        ? { steps: ['cancel'], waiting: 'ownRequest' }
        : { steps: ['approve', 'cancel'] };
    case 'approved':
      return { steps: ['markPaid', 'markFailed', 'cancel'] };
    default:
      return { steps: [] };
  }
}

/**
 * Gelen havale (BE-041/068, 06 H-56): eşleşmemiş havale eşleştirilir (k27: para çıkmaz, dört göz yok), yok sayılır,
 * alacak tahsilatına ayrılır ya da göndericiye iadesi istenir; iade isteğine istek sahibinden farklı bir fin karar
 * verir; onaylı iadenin EFT'sini herhangi bir fin kaydeder.
 */
export type TransferStep =
  | 'match'
  | 'ignore'
  | 'collect'
  | 'requestReturn'
  | 'approveReturn'
  | 'rejectReturn'
  | 'markReturned';

export function transferSteps(
  t: Pick<IncomingTransferDTO, 'status' | 'return'>,
  me: string,
): StepHint<TransferStep> {
  switch (t.status) {
    case 'unmatched':
      return { steps: ['match', 'collect', 'ignore', 'requestReturn'] };
    case 'ignored':
      return { steps: ['requestReturn'] };
    case 'return_requested':
      return mine(t.return?.requested_by, me)
        ? { steps: [], waiting: 'ownRequest' }
        : { steps: ['approveReturn', 'rejectReturn'] };
    case 'return_approved':
      return { steps: ['markReturned'] };
    default:
      return { steps: [] };
  }
}

/**
 * Alacaklı banka hesabı (BE-037): org başvurusu `pending_verification` → 1. göz (başvuran değil) belge + unvan
 * kontrolü → `pending_approval` → 2. göz (ne başvuran ne 1. göz) onay. Admin başvurusunda başvuran 1. gözdür.
 * Bekleyen hesabı herhangi biri reddeder; onaylı hesap yeniden doğrulamayla iptal edilir. Kanıtı yükleyen (başvuran ya
 * da reddedilen kanıtı yenileyen; `evidence_uploaded_by`, BE-159) hiçbir gözü olamaz (Go 403, BE-154b): ona yalnız ret.
 */
export type BankAccountStep = 'verify' | 'approve' | 'reject' | 'revoke';

export function bankAccountSteps(
  a: Pick<BankAccountAdminDTO, 'status' | 'submitted_by' | 'verified_by' | 'evidence_uploaded_by'>,
  me: string,
): StepHint<BankAccountStep> {
  switch (a.status) {
    case 'pending_verification':
      if (mine(a.submitted_by, me)) return { steps: ['reject'], waiting: 'ownRequest' };
      if (mine(a.evidence_uploaded_by, me)) return { steps: ['reject'], waiting: 'ownEvidence' };
      return { steps: ['verify', 'reject'] };
    case 'pending_approval':
      if (mine(a.submitted_by, me)) return { steps: ['reject'], waiting: 'ownRequest' };
      if (mine(a.evidence_uploaded_by, me)) return { steps: ['reject'], waiting: 'ownEvidence' };
      if (mine(a.verified_by, me)) return { steps: ['reject'], waiting: 'ownVerification' };
      return { steps: ['approve', 'reject'] };
    case 'approved':
      return { steps: ['revoke'] };
    default:
      return { steps: [] };
  }
}

/**
 * Koro tahsilat hesabı (BE-041): oluşturan değil başka bir yönetici onaylar ya da reddeder; etkin hesap varsayılan
 * yapılır (bütün yeni ödeme talimatları onun IBAN'ını gösterir) ya da emekliye ayrılır.
 */
export type CollectionAccountStep = 'approve' | 'reject' | 'makeDefault' | 'retire';

export function collectionAccountSteps(
  a: Pick<CollectionAccountDTO, 'status' | 'created_by' | 'is_default'>,
  me: string,
): StepHint<CollectionAccountStep> {
  switch (a.status) {
    case 'pending_approval':
      return mine(a.created_by, me)
        ? { steps: [], waiting: 'ownRequest' }
        : { steps: ['approve', 'reject'] };
    case 'active':
      return { steps: a.is_default ? ['retire'] : ['makeDefault', 'retire'] };
    default:
      return { steps: [] };
  }
}

/** Alacak tahsilatı (BE-068): talep edenden farklı bir fin onaylar; ret herhangi bir fin, yalnız `requested`. */
export type ReceivableStep = 'approve' | 'reject';

export function receivableSteps(
  c: Pick<ReceivableCollectionDTO, 'status' | 'requested_by'>,
  me: string,
): StepHint<ReceivableStep> {
  if (c.status !== 'requested') return { steps: [] };
  return mine(c.requested_by, me)
    ? { steps: ['reject'], waiting: 'ownRequest' }
    : { steps: ['approve', 'reject'] };
}

/**
 * Fatura (06 H-19): yüklenen belgeyi yükleyenden farklı bir fin doğrular (planlı + yüklenmiş: Go
 * `AwaitsVerification`); iptal edilmiş fatura ve düzenlenmiş kredi notu son durumdur. Belgeyi henüz yüklenmemiş
 * (ya da eşleşmediği bulunmuş) Koro faturasının belgesini fin yükler.
 *
 * BE-154b: kesilmiş faturanın reddedilen PDF'i yenilenince (`pdf_replaced_at` dolu, `verified_at` boş) yeni PDF'i
 * yükleyenden farklı bir fin **yeniden doğrular** (`reverify`; sonuç yalnız `issued`). Yüklenmiş (sağlayıcının ya da
 * Koro adına kesilmiş olmayan) PDF reddedilmişse yükleyen taraf ya da fin yeniden yükler (`replacePdf`); reddedilmiş ya
 * da taranmamış PDF doğrulanmaz.
 */
export type InvoiceStep = 'verify' | 'reverify' | 'upload' | 'replacePdf' | 'cancel';

export { awaitsReverification };

export function invoiceSteps(
  i: Pick<
    InvoiceAdminDTO,
    | 'status'
    | 'kind'
    | 'has_pdf'
    | 'uploaded_by'
    | 'issuing_mode'
    | 'pdf_file_state'
    | 'pdf_replaced_at'
    | 'verified_at'
  >,
  me: string,
): StepHint<InvoiceStep> {
  const steps: InvoiceStep[] = [];
  let waiting: Waiting | undefined;
  const uploaded = i.has_pdf && i.uploaded_by !== undefined;
  const checkable = i.pdf_file_state !== 'rejected' && i.pdf_file_state !== 'pending';
  const verify = (i.status === 'planned' && uploaded) || awaitsReverification(i);
  if (verify && checkable) {
    if (mine(i.uploaded_by, me)) waiting = 'ownRequest';
    else steps.push(i.status === 'issued' ? 'reverify' : 'verify');
  }
  if (invoicePdfReplaceable(i)) steps.push('replacePdf');
  const uploadable = (i.status === 'planned' && !uploaded) || i.status === 'mismatch';
  if (uploadable && i.issuing_mode !== 'provider') steps.push('upload');
  const final = i.status === 'cancelled' || (i.kind === 'credit_note' && i.status === 'issued');
  if (!final) steps.push('cancel');
  return { steps, waiting };
}

/** Hukuki taraf belgesi (T-236, 06 H-60): yükleyen doğrulayamaz; doğrulanmış belge yeniden doğrulanmaz. */
export function documentCanVerify(d: Pick<DocumentDTO, 'uploaded_by' | 'verified_at'>, me: string) {
  return !d.verified_at && !mine(d.uploaded_by, me);
}
