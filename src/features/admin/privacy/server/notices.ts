import 'server-only';

import {
  getListCurrentNoticesUrl,
  type listCurrentNoticesResponse,
} from '@/lib/api/generated/endpoints/consent/consent';
import type {
  ListCurrentNoticesParams,
  NoticeDTO,
  NoticeDTOLocale,
} from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { serverFetch } from '@/lib/api/server';

/**
 * Yürürlükteki metinler (`listCurrentNotices`), seçilen dilde (WEB-018). Uç herkese açıktır ama yönetim sayfasında
 * oturumlu ve önbelleksiz okunur (`serverFetch`); dil `Accept-Language` ile seçilir (Go yoksa yedek dile, kitle yoksa
 * `all`'a düşer; kalemin kendi `audience`/`locale`'i bunu gösterir). `fetchMine` başlık almadığı için doğrudan
 * `serverFetch`; 401 bu uçta yok (public).
 */
export async function readCurrentNotices(
  params: ListCurrentNoticesParams,
  locale: NoticeDTOLocale,
): Promise<NoticeDTO[]> {
  const response = await serverFetch<listCurrentNoticesResponse>(getListCurrentNoticesUrl(params), {
    headers: { 'Accept-Language': locale },
  });
  return okData(response).items;
}
