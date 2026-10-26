import type { BreachDTO, BreachDTOStatus, DsrAdminDTO } from '@/lib/api/generated/model';

/**
 * Yasal sürelerin **gösterimi** (WEB-018; saf, birim testli). Süre kuralı Go'dadır: başvuruda `due_at` = alındı + 30
 * gün (KVKK md. 13) ve `days_left` (yanıt anındaki tam gün, yukarı yuvarlanmış; ≤ 0 = gecikmiş), ihlalde
 * `authority_deadline_at` = tespit + 72 saat (Kurul bildirimi), `controller_deadline_at` = tespit + 24 saat (veri
 * sorumlusuna bildirim) ve kalan tam saatler (`authority_hours_left`, `controller_hours_left`: bildirilmemiş, kapanmamış
 * ihlalde; BE-129). Burada yalnız bu değerler sınıflanır; istemci saati hiç kullanılmaz.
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

/** Bildirim saati (Kurul ya da veri sorumlusu): yapıldı, süre işliyor (Go'nun tam saati) ya da yapılmadan kapandı. */
export type NoticeClock =
  | { state: 'notified'; at: string }
  | { state: 'running' | 'urgent' | 'overdue'; hoursLeft: number }
  | { state: 'closedUnnotified' };

export type BreachClock = { authority: NoticeClock; controller: NoticeClock };

/** Veri sorumlusu bildiriminin (24 saat) son 6 saati "acil" gösterilir (Go 6 saat kala da uyarır). Yalnız gösterim. */
export const CONTROLLER_URGENT_HOURS = 6;

function noticeClock(
  notifiedAt: string | undefined,
  hoursLeft: number | undefined,
  urgentHours: number,
): NoticeClock {
  if (notifiedAt) return { state: 'notified', at: notifiedAt };
  if (hoursLeft === undefined) return { state: 'closedUnnotified' };
  return {
    state: hoursLeft <= 0 ? 'overdue' : hoursLeft <= urgentHours ? 'urgent' : 'running',
    hoursLeft,
  };
}

/**
 * İhlalin iki bildirim saati yalnız Go'nun alanlarından (`authority_hours_left`, `controller_hours_left`: bildirim
 * yapılmamış, kapanmamış kayıtta tam saat; BE-129). İstemci saati kullanılmaz.
 */
export function breachClock(
  b: Pick<
    BreachDTO,
    | 'authority_hours_left'
    | 'authority_notified_at'
    | 'controller_hours_left'
    | 'controller_notified_at'
  >,
): BreachClock {
  return {
    authority: noticeClock(b.authority_notified_at, b.authority_hours_left, BREACH_URGENT_HOURS),
    controller: noticeClock(
      b.controller_notified_at,
      b.controller_hours_left,
      CONTROLLER_URGENT_HOURS,
    ),
  };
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
