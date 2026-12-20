import {
  type CtaMoment,
  type CtaNote,
  registrationCta,
  registrationGate,
} from '@/features/events/detail';
import { type EventView, toSignedInEventView } from '@/features/events/view';
import type { EventDTO, MyRegistrationDTO } from '@/lib/api/generated/model';

/**
 * Onaylı kaydın iptal penceresi (Go `CancelMyRegistration`: son iptal anına ve başlangıca kadar; WEB-175 K06). `until`
 * yalnız kulüp ayrı bir son iptal anı koyduysa ve başlangıçtan önceyse ("Son iptal: yarın 18:00"). Onay bekleyen ve
 * sıradaki kayıt her zaman geri çekilir; bu pencere onlara uygulanmaz. Son karar Go'nundur.
 */
export type CancelWindow = { open: boolean; until?: CtaMoment };

export function cancelWindow(
  event: Pick<EventView, 'startsAt' | 'cancelDeadlineAt' | 'timeZone'>,
  now: number,
): CancelWindow {
  const start = Date.parse(event.startsAt);
  const deadline = event.cancelDeadlineAt ? Date.parse(event.cancelDeadlineAt) : undefined;
  const closesAt = deadline !== undefined && deadline < start ? deadline : start;
  return {
    open: now < closesAt,
    ...(deadline !== undefined && deadline < start
      ? {
          until: {
            at: event.cancelDeadlineAt!,
            timeZone: event.timeZone,
            now: new Date(now).toISOString(),
          },
        }
      : {}),
  };
}

/** Yeni kayıt formunun girdileri: bekleme listesi, kulüp onayı, kontenjan dolu, "Son kayıt" satırı. */
export type RegistrationFormState = {
  waitlist: boolean;
  approval: boolean;
  full: boolean;
  deadline?: CtaNote;
};

/**
 * Oturumlu okurun etkinlikteki kayıt durumu (istek başına, önbelleksiz). Sırayla:
 * - `registration`: kaydı var. Kontenjan, kayıt süresi ve bekleme listesi kararlarından **önce** gelir (K02: son yeri alan
 *   öğrenci "Kontenjan doldu" yerine biletini görür). Onaylı kayda iptal penceresi (`cancel`, K06) eklenir.
 * - `closed`: yeni kayıt alınmaz (iptal, sona erdi, dolu, süre dışı); satırın nedeni.
 * - `form`: kayıt açık.
 * - `unknown`: kayıt durumu okunamadı (geçici hata; K05). Form **açılmaz**: kaydı olan öğrenci kaydının alınmadığını sanıp
 *   yeniden doldurmasın. "Yeniden dene" ve Biletler gösterilir.
 */
export type ViewerRegistration =
  | { signedIn: false }
  | { signedIn: true; unknown: true }
  | { signedIn: true; registration: MyRegistrationDTO; cancel?: CancelWindow }
  | { signedIn: true; closed: CtaNote }
  | { signedIn: true; form: RegistrationFormState };

/** `getEvent` yanıtından (oturumla) okurun durumu; saf, `now` istek anı. */
export function viewerFromEvent(event: EventDTO, now: number): ViewerRegistration {
  const view = toSignedInEventView(event);
  if (event.my_registration) {
    const registration = event.my_registration;
    return {
      signedIn: true,
      registration,
      ...(view && registration.status === 'confirmed' ? { cancel: cancelWindow(view, now) } : {}),
    };
  }
  if (!view) return { signedIn: true, closed: { key: 'eventUnavailable' } };
  const cta = registrationCta(view);
  if (cta.kind !== 'register') return { signedIn: true, closed: cta.note };
  const gate = registrationGate(view, { waitlist: cta.waitlist, now });
  if (!gate.open) return { signedIn: true, closed: gate.note };
  return {
    signedIn: true,
    form: {
      waitlist: cta.waitlist,
      approval: view.registrationMode === 'manual',
      full: cta.note?.key === 'full',
      ...(gate.deadline ? { deadline: gate.deadline } : {}),
    },
  };
}

/**
 * Toplantı adresi (K01): Go `online_url`'i yalnız onaylı katılımcıya ve yöneticiye verir; yüz yüze etkinlikte yok sayılır.
 * Önbellekli sayfaya girmez (istek başına okunur).
 */
export function onlineUrlOf(event: Pick<EventDTO, 'format' | 'online_url'>): string | undefined {
  return event.format !== 'in_person' && event.online_url ? event.online_url : undefined;
}
