import { getTranslations } from 'next-intl/server';

import { SectionNav } from '@/features/me/components/section-nav';
import { MY_CLUB_EVENTS_PATH, MY_EVENTS_PATH, MY_STAFF_EVENTS_PATH } from '@/lib/routes';

/** Etkinliklerim sekmeleri: kayıtlarım · kulüplerimin etkinlikleri · görevli olduğum etkinlikler. */
export async function MyEventsNav({ current }: { current: string }) {
  const t = await getTranslations('myEvents.nav');
  return (
    <SectionNav
      label={t('label')}
      current={current}
      items={[
        { href: MY_EVENTS_PATH, label: t('registrations') },
        { href: MY_CLUB_EVENTS_PATH, label: t('clubEvents') },
        { href: MY_STAFF_EVENTS_PATH, label: t('staffEvents') },
      ]}
    />
  );
}
