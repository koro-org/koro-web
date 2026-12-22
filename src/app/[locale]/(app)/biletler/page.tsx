import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { fetchMine } from '@/features/me/server/fetch';
import { PAGE_SIZE, PAST_PARAM, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { RegistrationList } from '@/features/my-events/components/registration-list';
import { hasEnded } from '@/features/my-events/ticket-state';
import { EVENTS_PATH } from '@/features/public/paths';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { Link } from '@/i18n/navigation';
import {
  getListMyRegistrationsUrl,
  getListMyStaffEventsUrl,
  type listMyRegistrationsResponse,
  type listMyStaffEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { TICKETS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('tickets');

/** Görevli satırları yalnız Yaklaşan sekmesinin ilk sayfasında (koro-design B17 notu). */
const STAFF_LIMIT = 10;

/**
 * Biletler (koro-design B17, WEB-110; `listMyRegistrations`): Yaklaşan (`upcoming=true`) ve Geçmiş (`?gecmis=1`)
 * sekmeleri, satır kaydın bilet ve kayıt sayfasına gider. Sözleşmede "yalnız bitmiş" süzgeci yok: Geçmiş sekmesi tüm
 * kayıtları başlangıca göre (Go'nun tek sırası) okur ve bitmemişleri sayfadan düşürür. Kapısında görevli olunan
 * yaklaşan etkinlikler Yaklaşan'ın başında "Görevlerim" listesidir (`listMyStaffEvents`); ilk 10'dan fazlası
 * "Tüm görevlerimi gör" ile görevli sayfasındadır (WEB-176, K11).
 */
async function Page(props: ListPageProps) {
  const { cursor, flag } = await readMineList(props);
  const past = flag(PAST_PARAM);
  const query: Record<string, string> = past ? { [PAST_PARAM]: '1' } : {};
  const [t, page, staff] = await Promise.all([
    getTranslations('tickets'),
    fetchMine<listMyRegistrationsResponse>(
      getListMyRegistrationsUrl({ limit: PAGE_SIZE, cursor, ...(past ? {} : { upcoming: true }) }),
    ),
    past || cursor
      ? null
      : fetchMine<listMyStaffEventsResponse>(getListMyStaffEventsUrl({ limit: STAFF_LIMIT })),
  ]);
  const now = new Date();
  const items = past ? page.items.filter((r) => hasEnded(r.event, now)) : page.items;
  const staffItems = staff?.items ?? [];
  const empty = items.length === 0 && staffItems.length === 0;
  return (
    <main id="main">
      <h1 className="mb-0 pt-2 pb-5 text-[32px] leading-[38px] font-bold tracking-[-0.03em] sm:pt-0 sm:text-5xl sm:leading-[52px] sm:tracking-[-0.035em]">
        {t('title')}
      </h1>
      <LinkTabs
        label={t('tabs.label')}
        value={past ? 'past' : 'upcoming'}
        site
        className="mb-0"
        items={[
          { value: 'upcoming', href: TICKETS_PATH, label: t('tabs.upcoming') },
          { value: 'past', href: `${TICKETS_PATH}?${PAST_PARAM}=1`, label: t('tabs.past') },
        ]}
      />
      <div>
        {empty ? (
          past ? (
            <BosDurum kind="start" title={t('pastEmpty')} />
          ) : (
            <BosDurum
              kind="start"
              title={t('empty')}
              action={
                <Link href={EVENTS_PATH} className={buttonVariants({ size: 'sm' })}>
                  {t('emptyAction')}
                </Link>
              }
            />
          )
        ) : (
          <RegistrationList
            items={items}
            staff={staffItems}
            staffMore={Boolean(staff?.next_cursor)}
          />
        )}
      </div>
      <Pager path={TICKETS_PATH} nextCursor={page.next_cursor} query={query} />
    </main>
  );
}

export default wholePage(Page);
