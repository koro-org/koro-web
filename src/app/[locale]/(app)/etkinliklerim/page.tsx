import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine } from '@/features/me/server/fetch';
import { PAGE_SIZE, PAST_PARAM, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { MyEventsNav } from '@/features/my-events/components/my-events-nav';
import { RegistrationList } from '@/features/my-events/components/registration-list';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { Link } from '@/i18n/navigation';
import {
  getListMyRegistrationsUrl,
  type listMyRegistrationsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { MY_EVENTS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('myEvents');

/** Kayıtlarım (`listMyRegistrations`): varsayılan yaklaşan/süren etkinlikler; `?gecmis=1` hepsi. */
export default async function Page(props: ListPageProps) {
  const { cursor, flag } = await readMineList(props);
  const past = flag(PAST_PARAM);
  const query: Record<string, string> = past ? { [PAST_PARAM]: '1' } : {};
  const [t, page] = await Promise.all([
    getTranslations('myEvents'),
    fetchMine<listMyRegistrationsResponse>(
      getListMyRegistrationsUrl({ limit: PAGE_SIZE, cursor, ...(past ? {} : { upcoming: true }) }),
    ),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <MyEventsNav current={MY_EVENTS_PATH} />
      <p className="text-sm">
        {past ? (
          <Link href={MY_EVENTS_PATH}>{t('showUpcoming')}</Link>
        ) : (
          <Link href={{ pathname: MY_EVENTS_PATH, query: { [PAST_PARAM]: '1' } }}>
            {t('showAll')}
          </Link>
        )}
      </p>
      {page.items.length > 0 ? (
        <RegistrationList items={page.items} />
      ) : (
        <EmptyState title={t(past ? 'emptyAll' : 'empty')} />
      )}
      <Pager path={MY_EVENTS_PATH} nextCursor={page.next_cursor} query={query} />
    </main>
  );
}
