import type { RegistrationSelfDTO } from '@/lib/api/generated/model';

/**
 * Biletler (koro-design B17–B18, WEB-110): kaydın ekrandaki hâli. Karar Go'nun alanlarından okunur, istemci
 * hesaplamaz: etkinlik iptali kayıt durumundan önce gelir; QR yalnız Go bileti verdiyse (`ticket_available`).
 * - `ticket`: onaylı, bilet hazır (QR koçanı).
 * - `confirmed`: onaylı ama bilet henüz yok (ör. Go bileti üretmedi); koçan bekleme görünümünde.
 * - `waitlisted` / `pending`: bekleme listesi ya da kulüp onayı bekleniyor.
 * - `attended`: girişte okutuldu (`checked_in`).
 * - `eventCancelled`: etkinlik iptal edildi.
 * - `closed`: kayıt kapandı (reddedildi, iptal edildi, geri çekildi, süresi doldu, katılmadı); metin durumun adıdır.
 */
export type TicketState =
  'ticket' | 'confirmed' | 'waitlisted' | 'pending' | 'attended' | 'eventCancelled' | 'closed';

type RegistrationLike = Pick<RegistrationSelfDTO, 'status' | 'ticket_available'> & {
  event: Pick<RegistrationSelfDTO['event'], 'status'>;
};

export function ticketState(r: RegistrationLike): TicketState {
  if (r.event.status === 'cancelled') return 'eventCancelled';
  switch (r.status) {
    case 'confirmed':
      return r.ticket_available ? 'ticket' : 'confirmed';
    case 'waitlisted':
      return 'waitlisted';
    case 'pending':
      return 'pending';
    case 'checked_in':
      return 'attended';
    default:
      return 'closed';
  }
}

/** İptal ya da geri çekme yapılabilecek durumlar (son karar Go'da: süre, etkinlik durumu). */
const CANCELLABLE: ReadonlySet<RegistrationSelfDTO['status']> = new Set([
  'pending',
  'confirmed',
  'waitlisted',
]);

export function canCancel(r: RegistrationLike): boolean {
  return CANCELLABLE.has(r.status) && r.event.status === 'published';
}

/** Etkinlik bitti mi (Geçmiş sekmesi; Go'nun `ends_at`'i, yoksa başlangıç). */
export function hasEnded(
  event: Pick<RegistrationSelfDTO['event'], 'starts_at' | 'ends_at'>,
  now: Date,
): boolean {
  return new Date(event.ends_at ?? event.starts_at).getTime() < now.getTime();
}
