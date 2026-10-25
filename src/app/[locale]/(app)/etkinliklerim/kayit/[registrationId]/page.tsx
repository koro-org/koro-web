import { notFound } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import { appTitle } from '@/features/me/metadata';
import { RegistrationDetail } from '@/features/my-events/components/registration-detail';
import { needsCurrentForm } from '@/features/my-events/answers';
import { loadFormForLabels } from '@/features/my-events/server/form';
import { initLocale } from '@/i18n/server';
import {
  getGetMyRegistrationUrl,
  type getMyRegistrationResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; registrationId: string }> };

export const generateMetadata = appTitle('registration');

/** Kayıt ayrıntısı (`getMyRegistration`; özel nitelikli yanıtları sahibine açar, Go okumayı denetim kaydına yazar). */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { registrationId } = await params;
  if (!isUuid(registrationId)) notFound();
  const registration = await fetchMine<getMyRegistrationResponse>(
    getGetMyRegistrationUrl(registrationId),
    { missing: [404] },
  );
  if (!registration) notFound();
  // Güncel form yalnız gerekiyorsa: yanıtlanan sürüm yoksa (eski kayıt) ya da rıza başlıkları için.
  const form = needsCurrentForm(registration)
    ? await loadFormForLabels(registration.event.event_id)
    : null;
  return (
    <main id="main">
      <RegistrationDetail registration={registration} form={form} />
    </main>
  );
}
