import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { signInHref } from '@/features/public/components/sign-in-action';
import { Link } from '@/i18n/navigation';
import { hasSessionCookie } from '@/lib/api/server';

import { loadViewerRegistration } from '../server/viewer';
import { EventRegistration } from './event-registration';

/**
 * Public etkinlik sayfasının kayıt eylemi. Sayfa gövdesi önbellekli ve anonimdir; bu bileşen önbelleğin **dışındaki**
 * `<Suspense>` deliğidir (istek başına çizilir): cookie yoksa giriş bağlantısı (Go'ya istek yok; birincil düğme
 * görünümünde, adı yine "Kayıt ol"), varsa okurun kaydı önbelleksiz okunur ve istemci kayıt bileşeni çizilir. Bekleme
 * sırasında da giriş bağlantısı görünür. Detay şablonu bu bileşeni kart ve mobil çubuk için iki kez çizer; okurun
 * kaydı istek başına bir kez okunur (`loadViewerRegistration`, React `cache`).
 */
export async function RegistrationAction({
  eventId,
  returnPath,
  waitlist = false,
  note,
}: {
  eventId: string;
  returnPath: string;
  waitlist?: boolean;
  /** Kartın altındaki etkinlik satırı ("48 kişi katılıyor"); okurun kaydı varsa onun durumu yazılır. */
  note?: ReactNode;
}) {
  const [registration, detail] = await Promise.all([
    getTranslations('registration'),
    getTranslations('events.detail'),
  ]);
  const signIn = (
    <>
      <span data-slot="cta-action" className="flex">
        <Link href={signInHref(returnPath)} rel="nofollow" className={buttonVariants()}>
          {waitlist ? detail('waitlistJoin') : registration('start')}
        </Link>
      </span>
      {note}
    </>
  );
  return (
    <Suspense fallback={signIn}>
      <ViewerAction eventId={eventId} signIn={signIn} waitlist={waitlist} note={note} />
    </Suspense>
  );
}

async function ViewerAction({
  eventId,
  signIn,
  waitlist,
  note,
}: {
  eventId: string;
  signIn: ReactNode;
  waitlist: boolean;
  note?: ReactNode;
}) {
  if (!(await hasSessionCookie())) return signIn;
  const viewer = await loadViewerRegistration(eventId);
  if (!viewer.signedIn) return signIn;
  return (
    <EventRegistration
      eventId={eventId}
      registration={viewer.registration}
      waitlist={waitlist}
      note={note}
    />
  );
}
