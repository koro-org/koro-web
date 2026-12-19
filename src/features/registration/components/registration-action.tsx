import { type ReactNode, Suspense } from 'react';

import { CtaStatus } from '@/features/events/components/event-detail-parts';
import { hasSessionCookie } from '@/lib/api/server';
import { LOGIN_PATH, REGISTER_PATH } from '@/lib/routes';

import { REGISTRATION_HASH } from '../return-path';
import { loadViewerRegistration } from '../server/viewer';
import { EventRegistration, RegistrationPending, RegistrationSignIn } from './event-registration';
import type { RegistrationCalendar, RegistrationSummary } from './registration-parts';

/** Kayıt eyleminin girdileri (etkinlik detayı verir; `RegistrationSlot`). */
export type RegistrationActionProps = {
  eventId: string;
  returnPath: string;
  waitlist?: boolean;
  /** Kulüp onaylayınca kesinleşir (`registration_mode: manual`). */
  approval?: boolean;
  /** Kartın altındaki etkinlik satırı ("14 kişi katılıyor"); okurun kaydı varsa onun durumu yazılır. */
  note?: ReactNode;
  summary: RegistrationSummary;
  calendar?: RegistrationCalendar;
};

/**
 * Public etkinlik sayfasının kayıt eylemi (WEB-099 → WEB-109). Sayfa gövdesi önbellekli ve anonimdir; bu bileşen
 * önbelleğin **dışındaki** `<Suspense>` deliğidir (istek başına çizilir): cookie yoksa "Kayıt ol" giriş istemi
 * penceresini açar (Giriş yap · Hesap oluştur; dönüşte bu sayfa, `?next=`; Go'ya istek yok), varsa okurun kaydı
 * önbelleksiz okunur ve istemci kayıt bileşeni çizilir. Bekleme sırasında aynı düğme kapalı görünür
 * (`RegistrationPending`, WEB-151). Detay şablonu bu bileşeni kart ve eylem çubuğu için iki kez çizer; okurun kaydı
 * istek başına bir kez okunur (React `cache`).
 */
export async function RegistrationAction(props: RegistrationActionProps) {
  const back = { next: props.returnPath + REGISTRATION_HASH };
  const signIn = (
    <RegistrationSignIn
      waitlist={props.waitlist}
      approval={props.approval}
      note={props.note}
      summary={props.summary}
      loginHref={{ pathname: LOGIN_PATH, query: back }}
      registerHref={{ pathname: REGISTER_PATH, query: back }}
    />
  );
  return (
    <Suspense
      fallback={
        <RegistrationPending
          waitlist={props.waitlist}
          approval={props.approval}
          note={props.note}
        />
      }
    >
      <ViewerAction {...props} signIn={signIn} />
    </Suspense>
  );
}

async function ViewerAction({
  signIn,
  returnPath: _returnPath,
  ...props
}: RegistrationActionProps & { signIn: ReactNode }) {
  if (!(await hasSessionCookie())) return signIn;
  const viewer = await loadViewerRegistration(props.eventId);
  if (!viewer.signedIn) return signIn;
  if (viewer.closed) return <CtaStatus note={viewer.closed} />;
  return <EventRegistration {...props} {...viewer.form} registration={viewer.registration} />;
}
