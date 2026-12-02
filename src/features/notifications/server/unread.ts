import 'server-only';

import { cache } from 'react';

import {
  getListMyNotificationsUrl,
  type listMyNotificationsResponse,
} from '@/lib/api/generated/endpoints/notify/notify';
import { okData } from '@/lib/api/http';
import { serverFetch } from '@/lib/api/server';

/** Üst çubuk zili ve alt çubuk için okunan en çok okunmamış bildirim ("9+" gösterimine yeter). */
export const UNREAD_PEEK = 10;

/**
 * Okunmamış bildirim sayısı ipucu (WEB-094; üst çubuk zili, mobil alt çubuk). Go'da sayaç ucu yok: okunmamışların ilk
 * `UNREAD_PEEK` kaydı okunur, sayı en çok 10 ("9+"). İstek başına bir kez (React `cache`; kişisel veri, "use cache"
 * yok). Kabuğu düşürmez: oturum geçersizse (401), hız sınırında ya da Go'ya ulaşılamazsa 0 (rozet yok).
 */
export const loadUnreadCount = cache(async (): Promise<number> => {
  try {
    const page = okData(
      await serverFetch<listMyNotificationsResponse>(
        getListMyNotificationsUrl({ limit: UNREAD_PEEK, unread_only: true }),
      ),
    );
    return page.items.filter((n) => !n.read_at).length;
  } catch {
    return 0;
  }
});
