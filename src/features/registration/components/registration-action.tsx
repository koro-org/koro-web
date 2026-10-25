import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { SignInAction } from '@/features/public/components/sign-in-action';
import { hasSessionCookie } from '@/lib/api/server';

import { loadViewerRegistration } from '../server/viewer';
import { EventRegistration } from './event-registration';

/**
 * Public etkinlik sayfasının kayıt eylemi. Sayfa gövdesi önbellekli ve anonimdir; bu bileşen önbelleğin **dışındaki**
 * `<Suspense>` deliğidir (istek başına çizilir): cookie yoksa giriş bağlantısı (Go'ya istek yok), varsa okurun kaydı
 * önbelleksiz okunur ve istemci kayıt bileşeni çizilir. Bekleme sırasında da giriş bağlantısı görünür.
 */
export async function RegistrationAction({
  eventId,
  returnPath,
}: {
  eventId: string;
  returnPath: string;
}) {
  const t = await getTranslations('events');
  const signIn = <SignInAction returnPath={returnPath}>{t('register')}</SignInAction>;
  return (
    <Suspense fallback={signIn}>
      <ViewerAction eventId={eventId} signIn={signIn} />
    </Suspense>
  );
}

async function ViewerAction({ eventId, signIn }: { eventId: string; signIn: ReactNode }) {
  if (!(await hasSessionCookie())) return signIn;
  const viewer = await loadViewerRegistration(eventId);
  if (!viewer.signedIn) return signIn;
  return <EventRegistration eventId={eventId} registration={viewer.registration} />;
}
