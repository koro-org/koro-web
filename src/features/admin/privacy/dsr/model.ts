import type { DsrAdminDTO } from '@/lib/api/generated/model';

import { ADMIN_ACTIONS, hasAnyRole } from '../../roles';

/**
 * Veri sahibi başvurusu (DSR) kuyruğu ve ayrıntısının **gösterim** kuralları (WEB-018; 03 §5.22, §6.1; saf, birim
 * testli). Durum geçişleri, kimlik doğrulama şartı, dört göz (profil raporunda ikinci onaycı ≠ ilk onaycı; platform
 * yöneticisi yalnız ikinci onay, k32) ve "personel kendi başvurusunu işleyemez" kuralı Go'dadır; burada yalnız hangi
 * düğmenin gösterileceği ve neyin beklendiği hesaplanır. Eksik/eski veride Go'nun kararına bırakılır.
 */

/** Kuyruk satırı: kişi bilgisi (ad, e-posta, açıklama, yanıt) **yok**; yalnız ayrıntı sayfasında, önbelleksiz. */
export type DsrQueueRow = Pick<
  DsrAdminDTO,
  'dsr_id' | 'type' | 'channel' | 'status' | 'received_at' | 'due_at' | 'days_left'
> & { hasAccount: boolean; assignedTo?: string; firstApprover?: string };

export function toQueueRow(d: DsrAdminDTO): DsrQueueRow {
  return {
    dsr_id: d.dsr_id,
    type: d.type,
    channel: d.channel,
    status: d.status,
    received_at: d.received_at,
    due_at: d.due_at,
    days_left: d.days_left,
    hasAccount: Boolean(d.user_id),
    ...(d.assigned_to ? { assignedTo: d.assigned_to } : {}),
    ...(d.first_approver ? { firstApprover: d.first_approver } : {}),
  };
}

const WORKABLE: readonly DsrAdminDTO['status'][] = ['received', 'identity_check', 'in_progress'];
const OPEN: readonly DsrAdminDTO['status'][] = [...WORKABLE, 'awaiting_second_approval'];

export type DsrStep = 'update' | 'approveFirst' | 'approveSecond' | 'complete' | 'reject';

/** Tamamlamanın önündeki Go koşulu (düğme yerine açıklama gösterilir). */
export type DsrBlocker = 'identity' | 'secondApproval' | 'ownFirstApproval';

export type DsrHint = {
  steps: DsrStep[];
  blockers: DsrBlocker[];
  /** Başvuru oturumdaki kullanıcının kendisine ait: personel kendi başvurusunu işleyemez (Go 403 `kvkk.own_request`). */
  own: boolean;
  /** Dışa aktarma dosyası var (yalnız DPO indirir; ≤ 5 dk imzalı adres, tıklanınca). */
  download: boolean;
};

export function dsrHint(
  d: Pick<
    DsrAdminDTO,
    | 'status'
    | 'type'
    | 'user_id'
    | 'identity_verified_at'
    | 'first_approver'
    | 'second_approver'
    | 'export_available'
  >,
  me: string,
  roles: readonly string[],
): DsrHint {
  const manager = hasAnyRole(roles, ADMIN_ACTIONS.dsrManage);
  const approver = hasAnyRole(roles, ADMIN_ACTIONS.dsrApprove);
  const download = manager && d.export_available;
  if (d.user_id && d.user_id === me) return { steps: [], blockers: [], own: true, download: false };

  const workable = WORKABLE.includes(d.status);
  const profiling = d.type === 'profiling_access';
  const steps: DsrStep[] = [];
  const blockers: DsrBlocker[] = [];

  if (manager && workable) steps.push('update');
  if (manager && profiling && workable && !d.first_approver) steps.push('approveFirst');
  if (d.status === 'awaiting_second_approval' && d.first_approver && !d.second_approver) {
    if (d.first_approver === me) blockers.push('ownFirstApproval');
    else if (approver) steps.push('approveSecond');
  }
  if (manager && workable) {
    if (!d.identity_verified_at) blockers.push('identity');
    if (profiling && !d.second_approver) blockers.push('secondApproval');
    if (blockers.length === 0) steps.push('complete');
  }
  if (manager && OPEN.includes(d.status)) steps.push('reject');
  return { steps, blockers, own: false, download };
}

/**
 * Tamamlamanın başlattığı geri alınamaz iş (Go `kvkk.service.outcome`): silme → hesap silme koşusu (oturumlar
 * hemen kapanır), erişim/kopya/profil raporu → dışa aktarma dosyası üretilir ve kişiye bildirilir; hesapsız başvuranda
 * silme/dışa aktarma yapılmaz (yalnız yanıt). Uyarı metni seçimi içindir.
 */
export type DsrOutcome = 'erasure' | 'export' | 'answer' | 'noAccount';

export function dsrOutcome(d: Pick<DsrAdminDTO, 'type' | 'user_id'>): DsrOutcome {
  const exports = d.type === 'access' || d.type === 'export' || d.type === 'profiling_access';
  if (!d.user_id && (d.type === 'erasure' || exports)) return 'noAccount';
  if (d.type === 'erasure') return 'erasure';
  return exports ? 'export' : 'answer';
}
