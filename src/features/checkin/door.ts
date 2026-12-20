import type { EventDTO } from '@/lib/api/generated/model';
import { MANAGER_ROLES } from '@/features/org/roles';

/**
 * Kapı ekranının görünüm kararları (WEB-176, WEB-184; saf, birim testli). **Yetki kararı değildir**: okutma, geçersiz
 * kılma ve yoklama Go'da `authz.Can` ile denetlenir. Buradaki ipuçları yalnız kişinin göremeyeceği işlemi ekrana
 * koymamak içindir.
 */

/**
 * Kapıdaki yetki (ipucu; `getEvent.door_access`, BE-281): `scanner` yalnız okutur, sayacı ve son okutmaları görür;
 * `manager` girişi geçersiz kılar ve yoklamayı kesinleştirir. Go bunu etkinlik bittikten sonra da verir. `unknown`:
 * Go alanı göndermedi (kapıda yetkisi yok; sayfa okumaları zaten 403 olur). O durumda `showsManagement` ilkesi geçer:
 * eylemler gösterilir, karar Go'nundur.
 */
export type DoorAccess = 'scanner' | 'manager' | 'unknown';

export type DoorRole = {
  access: DoorAccess;
  /** Yalnız kapı görevlisi (kulüpte yönetim rolü yok): etkinliğin öteki yönetim sekmeleri gösterilmez. */
  doorOnly: boolean;
};

/** Kulüp yönetim rolü mü (`club_admin`; 03 §1.2). */
export function isClubManager(role: string | undefined): boolean {
  return role !== undefined && (MANAGER_ROLES.club as readonly string[]).includes(role);
}

/**
 * Oturumdaki kişinin bu etkinliğin kapısındaki yetkisi. Esas Go'nun `door_access`'idir (`getEvent`; aynı kural
 * `listMyStaffEvents`'te). Alan yoksa kulüp yöneticisi `manager` sayılır (yönetim ekranları zaten onun), öteki kişi
 * `unknown`. Kulüpte yönetim rolü olmadan kapıda çalışan kişi yalnız Kapı sekmesini görür (öteki sekmeler ona 403).
 */
export function doorRole(role: string | undefined, event: Pick<EventDTO, 'door_access'>): DoorRole {
  const manager = isClubManager(role);
  const access = event.door_access ?? (manager ? 'manager' : 'unknown');
  return { access, doorOnly: !manager && event.door_access !== undefined };
}

/** Sistem yoklamayı bitişten bu kadar sonra kendisi kapatır (`finalizeEventAttendance` açıklaması). */
export const AUTO_FINALIZE_MS = 24 * 60 * 60 * 1000;

/**
 * Kapının durumu (Go `checkinOpen`): `open` okutma yapılabilir; `off` etkinlikte giriş kontrolü kapalı; `draft`
 * yayımlanmamış; `cancelled` iptal; `finalized` yoklama kesinleşti (`attendance_finalized_at`, BE-281: elle ya da
 * sistemce); `closed` yoklama bitişten 24 saat sonra kendiliğinden kapandı ama kesinleşme anı henüz görünmüyor.
 */
export type DoorState = 'open' | 'off' | 'draft' | 'cancelled' | 'finalized' | 'closed';

type DoorEvent = Pick<
  EventDTO,
  'checkin_enabled' | 'status' | 'ends_at' | 'attendance_finalized_at'
>;

export function doorState(event: DoorEvent, now: Date): DoorState {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'draft') return 'draft';
  if (event.attendance_finalized_at) return 'finalized';
  if (!event.checkin_enabled) return 'off';
  if (now.getTime() >= new Date(event.ends_at).getTime() + AUTO_FINALIZE_MS) return 'closed';
  return 'open';
}

export type DoorView = {
  state: DoorState;
  /** Kod formu yalnız açık kapıda. */
  desk: boolean;
  /** Son okutmalarda "girişi geçersiz kıl": yönetici, yoklama kapanmadan. */
  canVoid: boolean;
  /** Yoklamayı kesinleştir: `now` bitişten sonra açık kapıda; `later` yöneticiye "etkinlik bitince" notu. */
  finalize: 'now' | 'later' | 'hidden';
};

export function doorView(event: DoorEvent, access: DoorAccess, now: Date): DoorView {
  const state = doorState(event, now);
  const manages = access !== 'scanner';
  const ended = now.getTime() >= new Date(event.ends_at).getTime();
  return {
    state,
    desk: state === 'open',
    canVoid: manages && state !== 'closed' && state !== 'finalized',
    finalize: !manages || state !== 'open' ? 'hidden' : ended ? 'now' : 'later',
  };
}
