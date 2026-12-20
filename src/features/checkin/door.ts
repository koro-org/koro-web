import type { EventDTO, StaffEventDTO } from '@/lib/api/generated/model';
import { MANAGER_ROLES } from '@/features/org/roles';

/**
 * Kapı ekranının görünüm kararları (WEB-176; saf, birim testli). **Yetki kararı değildir**: okutma, geçersiz kılma ve
 * yoklama Go'da `authz.Can` ile denetlenir. Buradaki ipuçları yalnız kişinin göremeyeceği işlemi ekrana koymamak içindir.
 */

/**
 * Kapıdaki yetki (ipucu): `scanner` yalnız okutur, sayacı ve son okutmaları görür; `manager` girişi geçersiz kılar ve
 * yoklamayı kesinleştirir. `unknown`: Go'dan öğrenilemedi (görevli listesi yalnız bitmemiş etkinlikleri verir). Bu
 * durumda `showsManagement` ilkesi geçer: eylemler gösterilir, karar Go'nundur.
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
 * Oturumdaki kişinin bu etkinliğin kapısındaki yetkisi. Kulüp yöneticisi her zaman `manager`. Öteki kişilerde
 * `listMyStaffEvents` satırı (`door_access`, `staff_role`) esastır; satır yoksa `unknown`.
 */
export function doorRole(
  role: string | undefined,
  row: Pick<StaffEventDTO, 'door_access' | 'staff_role'> | undefined,
): DoorRole {
  if (isClubManager(role)) return { access: 'manager', doorOnly: false };
  if (!row) return { access: 'unknown', doorOnly: false };
  return { access: row.door_access, doorOnly: row.staff_role !== undefined };
}

/** Sistem yoklamayı bitişten bu kadar sonra kendisi kapatır (`finalizeEventAttendance` açıklaması). */
export const AUTO_FINALIZE_MS = 24 * 60 * 60 * 1000;

/**
 * Kapının durumu (Go `checkinOpen`): `open` okutma yapılabilir; `off` etkinlikte giriş kontrolü kapalı; `draft`
 * yayımlanmamış; `cancelled` iptal; `closed` yoklama kendiliğinden kapandı (bitişten 24 saat sonra). Elle
 * kesinleştirilmiş yoklama sözleşmede görünmez: o durumda Go 409 döner, form hatayı gösterir.
 */
export type DoorState = 'open' | 'off' | 'draft' | 'cancelled' | 'closed';

type DoorEvent = Pick<EventDTO, 'checkin_enabled' | 'status' | 'ends_at'>;

export function doorState(event: DoorEvent, now: Date): DoorState {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'draft') return 'draft';
  if (!event.checkin_enabled) return 'off';
  if (now.getTime() >= new Date(event.ends_at).getTime() + AUTO_FINALIZE_MS) return 'closed';
  return 'open';
}

export type DoorView = {
  state: DoorState;
  /** Kod formu yalnız açık kapıda. */
  desk: boolean;
  /** Son okutmalarda "girişi geçersiz kıl". */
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
    canVoid: manages && state !== 'closed',
    finalize: !manages || state !== 'open' ? 'hidden' : ended ? 'now' : 'later',
  };
}
