import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { EylemDugmesi } from '@/features/me/components/eylem-dugmesi';
import { SAYFA_GENISLIGI, SayfaBasligi, SayfaUst } from '@/features/me/components/site-page';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { NotificationList } from '@/features/notifications/components/notification-list';
import { NotificationsEmpty } from '@/features/notifications/components/notifications-empty';
import { loadNotificationsEmptyKind } from '@/features/notifications/server/follows';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyNotificationsUrl,
  type listMyNotificationsResponse,
} from '@/lib/api/generated/endpoints/notify/notify';
import { NOTIFICATIONS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('notifications');

/**
 * Bildirimler (koro-design B19, WEB-111): başlık + "Tümünü okundu say" (yalnız okunmamış varken), gün başlıklı tek
 * liste. Boşta yön takiplere göre (WEB-178, `NotificationsEmpty`): takip yoksa "Kulüpleri keşfet", takip edilen her
 * kulübün bildirimi kapalıysa "Bildirimleri yönet". Takipler yalnız ilk sayfa boşken okunur. Yükleniyor ve hata
 * hâlleri segmentin `loading.tsx`/`error.tsx`'inde. Oturumsuz okur proxy'de girişe döner (`?next=`).
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('notifications'),
    fetchMine<listMyNotificationsResponse>(getListMyNotificationsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  const emptyKind =
    page.items.length > 0 ? null : cursor ? 'quiet' : await loadNotificationsEmptyKind();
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
      {emptyKind ? (
        <NotificationsEmpty kind={emptyKind} />
      ) : (
        <NotificationList items={page.items} />
      )}
      <Pager path={NOTIFICATIONS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}

export default wholePage(Page);
