import 'server-only';

import { unstable_rethrow } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListMyFollowsUrl,
  type listMyFollowsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { listMyFollowsQueryLimitMax } from '@/lib/api/generated/zod/feed/feed.zod';

import { type NotificationsEmptyKind, notificationsEmptyKind } from '../empty';

/**
 * Boş bildirim listesinde hangi yolun önerileceği (WEB-178): okurun takiplerinin ilk sayfası (`listMyFollows`,
 * sözleşme sınırı kadar). Okunamazsa sayfa düşmez, keşif önerilir (oturum düşmesi giriş yönlendirmesi olarak fırlar).
 * Kişisel veri önbelleğe girmez (`fetchMine`, no-store).
 */
export async function loadNotificationsEmptyKind(): Promise<NotificationsEmptyKind> {
  try {
    return notificationsEmptyKind(
      await fetchMine<listMyFollowsResponse>(
        getListMyFollowsUrl({ limit: listMyFollowsQueryLimitMax }),
      ),
    );
  } catch (error) {
    unstable_rethrow(error);
    return notificationsEmptyKind(null);
  }
}
