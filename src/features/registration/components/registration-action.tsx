import { type ReactNode, Suspense } from 'react';

import { CtaStatus } from '@/features/events/components/event-detail-parts';
import { type CtaNote, type RegistrationTiming, registrationGate } from '@/features/events/detail';
import { hasSessionCookie } from '@/lib/api/server';
import { LOGIN_PATH, REGISTER_PATH } from '@/lib/routes';

import { REGISTRATION_HASH } from '../return-path';
import { loadViewerRegistration } from '../server/viewer';
import type { ViewerRegistration } from '../viewer-state';
import {
  EventRegistration,
  RegistrationPending,
  RegistrationSignIn,
  RegistrationUnknown,
} from './event-registration';
import type { RegistrationCalendar, RegistrationSummary } from './registration-parts';

/** Kayıt yuvasının girdileri (etkinlik detayı verir; `RegistrationSlot`). */
export type RegistrationSlotProps = {
  waitlist?: boolean;
  /** Kulüp onaylayınca kesinleşir (`registration_mode: manual`). */
  approval?: boolean;
  /** Kontenjan dolu (önbellekli sayıyla). */
  full?: boolean;
  /**
   * Yeni kayıt alınmıyor (kontenjan doldu, bekleme listesi yok): kaydı olmayan "Dolu" görür, kaydı olanın kendi durumu
   * çizilir (WEB-175 K02).
   */
  closed?: CtaNote;
  /** Kartın altındaki etkinlik satırı ("14 kişi katılıyor"); okurun kaydı varsa onun durumu yazılır. */
  note?: ReactNode;
  /** Kayıt penceresi: açılış, kapanış, başlangıç, bitiş (karar istek anında; K03). */
  timing: RegistrationTiming;
  summary: RegistrationSummary;
  calendar?: RegistrationCalendar;
};

export type RegistrationActionProps = RegistrationSlotProps & {
  eventId: string;
  returnPath: string;
};

/**
 * Public etkinlik sayfasının kayıt eylemi (WEB-099 → WEB-109). Sayfa gövdesi önbellekli ve anonimdir; bu bileşen
 * önbelleğin **dışındaki** `<Suspense>` deliğidir (istek başına çizilir). Cookie yoksa kayıt penceresinin açık olup
 * olmadığına istek anında bakılır (K03: "Kayıt yarın 10:00'da açılıyor", "Son kayıt: …", "Etkinliğe kayıt süresi sona
 * erdi"); açıksa "Kayıt ol" giriş istemi penceresini açar (Giriş yap · Hesap oluştur; dönüşte bu sayfa, `?next=`; Go'ya
 * istek yok). Cookie varsa okurun kaydı önbelleksiz okunur (`ViewerRegistrationView`). Bekleme sırasında aynı düğme
 * kapalı görünür (`RegistrationPending`, WEB-151); yeni kayıt alınmıyorsa yalnız durum. Detay şablonu bu bileşeni kart ve
 * eylem çubuğu için iki kez çizer; okurun kaydı istek başına bir kez okunur (React `cache`).
 */
export async function RegistrationAction(props: RegistrationActionProps) {
  return (
    <Suspense
      fallback={
        props.closed ? (
          <CtaStatus note={props.closed} />
        ) : (
          <RegistrationPending
            waitlist={props.waitlist}
            approval={props.approval}
            full={props.full}
            note={props.note}
          />
        )
      }
    >
      <ViewerAction {...props} />
    </Suspense>
  );
}

async function ViewerAction({ returnPath, ...props }: RegistrationActionProps) {
  const signedIn = await hasSessionCookie();
  const viewer: ViewerRegistration = signedIn
    ? await loadViewerRegistration(props.eventId)
    : { signedIn: false };
  if (viewer.signedIn) return <ViewerRegistrationView viewer={viewer} {...props} />;
  if (props.closed) return <CtaStatus note={props.closed} />;
  // Oturum cookie'si okunduktan sonra: istek anı önbelleğe girmez.
  const gate = registrationGate(props.timing, {
    waitlist: !!props.waitlist,
    now: new Date().getTime(),
  });
  if (!gate.open) return <CtaStatus note={gate.note} />;
  const back = { next: returnPath + REGISTRATION_HASH };
  return (
    <RegistrationSignIn
      waitlist={props.waitlist}
      approval={props.approval}
      full={props.full}
      note={props.note}
      deadline={gate.deadline ? <CtaStatus note={gate.deadline} line /> : undefined}
      summary={props.summary}
      loginHref={{ pathname: LOGIN_PATH, query: back }}
      registerHref={{ pathname: REGISTER_PATH, query: back }}
    />
  );
}

/**
 * Oturumlu okurun kayıt yuvası (public sayfanın deliği ve oturumlu etkinlik sayfası ortak; durum `viewerFromEvent`):
 * kaydı varsa kendi durumu (K02), okunamadıysa "Kaydını kontrol edemedik" (K05), yeni kayıt alınmıyorsa gerekçe, açıksa
 * form ve "Son kayıt" satırı (K03).
 */
export function ViewerRegistrationView({
  viewer,
  eventId,
  note,
  summary,
  calendar,
}: RegistrationSlotProps & {
  eventId: string;
  viewer: Exclude<ViewerRegistration, { signedIn: false }>;
}) {
  if ('unknown' in viewer) return <RegistrationUnknown />;
  if ('closed' in viewer) return <CtaStatus note={viewer.closed} />;
  if ('registration' in viewer) {
    return (
      <EventRegistration
        eventId={eventId}
        registration={viewer.registration}
        cancel={viewer.cancel}
        summary={summary}
      />
    );
  }
  const { deadline, ...form } = viewer.form;
  return (
    <EventRegistration
      eventId={eventId}
      {...form}
      note={note}
      deadline={deadline ? <CtaStatus note={deadline} line /> : undefined}
      summary={summary}
      calendar={calendar}
    />
  );
}
