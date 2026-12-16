import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { EylemDugmesi } from '@/features/me/components/eylem-dugmesi';
import { SAYFA_GENISLIGI, SayfaBasligi, SayfaUst } from '@/features/me/components/site-page';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { NotificationList } from '@/features/notifications/components/notification-list';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListMyNotificationsUrl,
  type listMyNotificationsResponse,
} from '@/lib/api/generated/endpoints/notify/notify';
import { NOTIFICATIONS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('notifications');

/**
 * Bildirimler (koro-design B19, WEB-111): başlık + "Tümünü okundu say" (yalnız okunmamış varken), gün başlıklı tek
 * liste, boşta "Kulüpleri keşfet". Yükleniyor ve hata hâlleri segmentin `loading.tsx`/`error.tsx`'inde. Oturumsuz okur
 * proxy'de girişe döner (`?next=`).
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('notifications'),
    fetchMine<listMyNotificationsResponse>(getListMyNotificationsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  return (
    <main id="main" className={SAYFA_GENISLIGI.liste}>
      <SayfaUst>
        <SayfaBasligi>{t('title')}</SayfaBasligi>
        {page.items.some((n) => !n.read_at) ? (
          <EylemDugmesi
            action={{ kind: 'markAllNotificationsRead' }}
            label={t('markAllRead')}
            done={t('page.allReadDone')}
          />
        ) : null}
      </SayfaUst>
      {page.items.length > 0 ? (
        <NotificationList items={page.items} />
      ) : (
        <BosDurum
          kind="start"
          title={t('empty')}
          description={t('page.emptyBody')}
          action={
            <Link href={CLUBS_PATH} className={buttonVariants({ size: 'sm' })}>
              {t('page.discoverClubs')}
            </Link>
          }
        />
      )}
      <Pager path={NOTIFICATIONS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
