import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { appTitle } from '@/features/me/metadata';
import { TicketPanel } from '@/features/my-events/components/ticket-panel';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import { isUuid } from '@/lib/ids';
import { myRegistrationPath } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; registrationId: string }> };

export const generateMetadata = appTitle('ticket');

/**
 * Bilet sayfası. Bilet verisi sunucuda okunmaz ve HTML'e gömülmez: tarayıcı Go'dan doğrudan okur (`TicketPanel`),
 * böylece QR yükü yalnız bu kullanıcının tarayıcı belleğinde kalır.
 */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { registrationId } = await params;
  if (!isUuid(registrationId)) notFound();
  const t = await getTranslations('myEvents.ticket');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <TicketPanel registrationId={registrationId} />
      <p>
        <Link href={myRegistrationPath(registrationId)}>{t('back')}</Link>
      </p>
    </main>
  );
}
