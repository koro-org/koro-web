import { getTranslations } from 'next-intl/server';

import { EtkinlikOzeti } from '@/features/auth/components/hesap';
import { RegisterForm } from '@/features/auth/components/register-form';
import { nextEventSummary } from '@/features/auth/server/next-event';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { HOME_AFTER_LOGIN, safeNextPath } from '@/lib/routes';

export const generateMetadata = titleMetadata('auth.register.title');

type Props = LocaleParams & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Hesap aç (koro-design B13, WEB-110). `?next=` girişten taşınır (`safeNextPath`): "Giriş yap" bağlantıları dönüş yolunu
 * korur; etkinlikten gelindiyse kişi türü adımı atlanır ve 1. adımda etkinlik özeti çizilir.
 */
export default async function Page({ params, searchParams }: Props) {
  await initLocale(params);
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === 'string' ? next : undefined);
  const carried = target === HOME_AFTER_LOGIN ? undefined : target;
  const [t, event] = await Promise.all([
    getTranslations('auth.register'),
    nextEventSummary(carried, 'register'),
  ]);
  return (
    <RegisterForm
      next={event?.registration?.path ?? carried}
      registrationEventId={event?.registration?.eventId}
      skipPersona={event !== null}
      intro={
        event ? (
          <EtkinlikOzeti
            startsAt={event.startsAt}
            timeZone={event.timeZone}
            title={t('forEvent', { event: event.title })}
            detail={event.detail}
          />
        ) : null
      }
    />
  );
}
