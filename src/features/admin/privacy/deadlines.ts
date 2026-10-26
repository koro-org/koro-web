import type { BreachDTO, BreachDTOStatus, DsrAdminDTO } from '@/lib/api/generated/model';

/**
 * Yasal sürelerin **gösterimi** (WEB-018; saf, birim testli). Süre kuralı Go'dadır: başvuruda `due_at` = alındı + 30
 * gün (KVKK md. 13) ve `days_left` (yanıt anındaki tam gün, yukarı yuvarlanmış; ≤ 0 = gecikmiş), ihlalde
 * `authority_deadline_at` = tespit + 72 saat (Kurul bildirimi), `controller_deadline_at` = tespit + 24 saat (veri
 * sorumlusuna bildirim) ve `authority_hours_left` (Kurul'a bildirilmemiş, kapanmamış ihlalde tam saat). Burada yalnız bu
 * değerler sınıflanır; istemci saati yalnız Go'nun saat sayısı vermediği veri sorumlusu bildiriminin "geçti mi"
 * gösteriminde kullanılır (karar değil).
 */

/** Go `kvkk.WarnBefore` (01 §7 `kvkk.dsr_deadlines`): DPO son 7 günde uyarılır. Yalnız gösterim eşiği. */
export const DSR_WARN_DAYS = 7;
/** Kurul bildirim süresinin son 24 saati "acil" gösterilir (Go 48/24/6 saat kala da uyarır). */
export const BREACH_URGENT_HOURS = 24;

const OPEN_DSR: readonly DsrAdminDTO['status'][] = [
  'received',
  'identity_check',
  'in_progress',
  'awaiting_second_approval',
];

export type DsrDeadline =
  { state: 'closed' } | { state: 'running' | 'warning' | 'overdue'; daysLeft: number };

export function dsrDeadline(d: Pick<DsrAdminDTO, 'status' | 'days_left'>): DsrDeadline {
  if (!OPEN_DSR.includes(d.status)) return { state: 'closed' };
  const state = d.days_left <= 0 ? 'overdue' : d.days_left <= DSR_WARN_DAYS ? 'warning' : 'running';
  return { state, daysLeft: d.days_left };
}

export type AuthorityClock =
  | { state: 'notified'; at: string }
  | { state: 'running' | 'urgent' | 'overdue'; hoursLeft: number }
  | { state: 'closedUnnotified' };

export type ControllerClock = { state: 'notified'; at: string } | { state: 'pending' | 'overdue' };

export type BreachClock = { authority: AuthorityClock; controller: ControllerClock };

export function breachClock(
  b: Pick<
    BreachDTO,
    | 'authority_hours_left'
    | 'authority_notified_at'
    | 'controller_deadline_at'
    | 'controller_notified_at'
    | 'status'
  >,
  now: Date,
): BreachClock {
  let authority: AuthorityClock;
  if (b.authority_notified_at) authority = { state: 'notified', at: b.authority_notified_at };
  else if (b.authority_hours_left === undefined) authority = { state: 'closedUnnotified' };
  else {
    const hoursLeft = b.authority_hours_left;
    authority = {
      state: hoursLeft <= 0 ? 'overdue' : hoursLeft <= BREACH_URGENT_HOURS ? 'urgent' : 'running',
      hoursLeft,
    };
  }
  const controller: ControllerClock = b.controller_notified_at
    ? { state: 'notified', at: b.controller_notified_at }
    : { state: Date.parse(b.controller_deadline_at) <= now.getTime() ? 'overdue' : 'pending' };
  return { authority, controller };
}

/** İhlal durumu yalnız ileri gider (Go: open → contained → notified → closed; kapanmış kayıt değişmez). */
export const BREACH_STATUSES: readonly BreachDTOStatus[] = [
  'open',
  'contained',
  'notified',
  'closed',
];

/** Güncelleme formunun seçebileceği durumlar: şimdiki ve ilerisi, kapanış hariç (kapanış ayrı, açık onaylı adım). */
export function forwardBreachStatuses(current: BreachDTOStatus): BreachDTOStatus[] {
  const from = BREACH_STATUSES.indexOf(current);
  return BREACH_STATUSES.filter((s, i) => i >= from && s !== 'closed');
}
