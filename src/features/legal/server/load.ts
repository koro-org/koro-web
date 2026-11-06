import 'server-only';

import { cache } from 'react';

import {
  getListCurrentNoticesUrl,
  type listCurrentNoticesResponse,
} from '@/lib/api/generated/endpoints/consent/consent';
import type { ListCurrentNoticesAudience, NoticeDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { anonymousFetch } from '@/lib/api/server';

import type { LegalKind } from '../paths';

export type CurrentNoticeState =
  { state: 'published'; notice: NoticeDTO } | { state: 'none' } | { state: 'unavailable' };

/**
 * Yürürlükteki metin (`listCurrentNotices`, anonim; metnin gövdesi yanıtta olduğundan `getNoticeVersion` gerekmez).
 * **Önbellek yok:** Go metin yayımlanınca web'e yayın webhook'u göndermez (`webcache` etiketi yok), "use cache" eski
 * metni süresiz tutardı; yeni sürüm ve emeklilik sonraki istekte görünür. Bu yüzden `anonymousFetch`: hız sınırı gerçek
 * istemciyi sayar. Dil adresten (`Accept-Language`); Go o dilde metin yoksa `tr-TR`'ye düşer.
 *
 * "Yayımlanmadı" yalnız Go boş liste dediğinde söylenir; hız sınırı, 5xx ve ağ hatası `unavailable` (metin yok gibi
 * gösterilmez). Sayfa ve metadata aynı isteği paylaşır (React `cache`).
 */
export const loadCurrentNotice = cache(
  async (
    kind: LegalKind,
    audience: ListCurrentNoticesAudience,
    locale: string,
  ): Promise<CurrentNoticeState> => {
    try {
      const response = await anonymousFetch<listCurrentNoticesResponse>(
        getListCurrentNoticesUrl({ audience, kind }),
        { headers: { 'Accept-Language': locale } },
      );
      const notice = okData(response).items.find((item) => item.kind === kind);
      return notice ? { state: 'published', notice } : { state: 'none' };
    } catch {
      return { state: 'unavailable' };
    }
  },
);
