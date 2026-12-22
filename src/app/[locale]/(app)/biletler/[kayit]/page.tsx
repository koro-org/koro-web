import { getTranslations } from 'next-intl/server';

import { GeriBaglanti } from '@/components/koro/geri-baglanti';
import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { fetchMine } from '@/features/me/server/fetch';
import { appTitle } from '@/features/me/metadata';
import { needsCurrentForm } from '@/features/my-events/answers';
import { TicketPage } from '@/features/my-events/components/ticket-page';
import { loadEventForTicket } from '@/features/my-events/server/event';
import { loadFormForLabels } from '@/features/my-events/server/form';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  getGetMyRegistrationUrl,
  type getMyRegistrationResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { isUuid } from '@/lib/ids';
import { TICKETS_PATH } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; kayit: string }> };

export const generateMetadata = appTitle('ticket');

/**
 * Bilet ve kayıt (koro-design B18, WEB-110): `getMyRegistration` (özel nitelikli yanıtları sahibine açar, Go okumayı
 * denetim kaydına yazar) + bilet sahibinin adı (`getMe`). Bilet verisi sunucuda okunmaz ve HTML'e gömülmez: tarayıcı
 * Go'dan doğrudan okur (`TicketProvider`). Kayıt yoksa ya da başkasınınsa "Bu bilet bulunamadı." (Go 404).
 */
async function Page({ params }: Props) {
  await initLocale(params);
  const { kayit } = await params;
  const [t, registration, me] = await Promise.all([
    getTranslations('tickets.detail'),
    isUuid(kayit)
      ? fetchMine<getMyRegistrationResponse>(getGetMyRegistrationUrl(kayit), { missing: [404] })
      : null,
    getCurrentUser(),
  ]);
  // Güncel form yalnız gerekiyorsa: yanıtlanan sürüm yoksa (eski kayıt) ya da rıza başlıkları için. Etkinliğin oturumlu
  // okuması yalnız yayındaki etkinlikte (adres, toplantı adresi, son iptal; WEB-175).
  const [form, event] = registration
    ? await Promise.all([
        needsCurrentForm(registration) ? loadFormForLabels(registration.event.event_id) : null,
        registration.event.status === 'published'
          ? loadEventForTicket(registration.event.event_id)
          : null,
      ])
    : [null, null];
  return (
    <main id="main" className="-mt-6 sm:-mt-8">
      <GeriBaglanti href={TICKETS_PATH}>{t('back')}</GeriBaglanti>
      <h1 className="sr-only">{t('title')}</h1>
      {registration ? (
        <TicketPage
          registration={registration}
          form={form}
          event={event}
          now={new Date().getTime()}
          holder={[me.first_name, me.last_name].filter(Boolean).join(' ')}
        />
      ) : (
        <BosDurum
          kind="start"
          title={t('notFound')}
          action={
            <Link href={TICKETS_PATH} className={buttonVariants({ size: 'sm' })}>
              {t('notFoundAction')}
            </Link>
          }
        />
      )}
    </main>
  );
}

export default wholePage(Page);
