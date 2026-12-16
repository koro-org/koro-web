import { getTranslations } from 'next-intl/server';

import { SectionNav } from '@/features/me/components/section-nav';
import { MY_CLUB_EVENTS_PATH, MY_STAFF_EVENTS_PATH, TICKETS_PATH } from '@/lib/routes';

/** Etkinlik sekmeleri: biletler · kulüplerimin etkinlikleri · görevli olduğum etkinlikler. */
export async function MyEventsNav({ current }: { current: string }) {
  const t = await getTranslations('myEvents.nav');
  return (
    <SectionNav
      label={t('label')}
      current={current}
      items={[
        { href: TICKETS_PATH, label: t('tickets') },
        { href: MY_CLUB_EVENTS_PATH, label: t('clubEvents') },
        { href: MY_STAFF_EVENTS_PATH, label: t('staffEvents') },
      ]}
    />
  );
}
