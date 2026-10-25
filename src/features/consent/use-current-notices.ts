'use client';

import { useLocale } from 'next-intl';

import {
  getListCurrentNoticesQueryKey,
  useListCurrentNotices,
} from '@/lib/api/generated/endpoints/consent/consent';
import type { ListCurrentNoticesAudience } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';

/**
 * Kitlenin yürürlükteki metinleri (aydınlatma, rıza, kullanım koşulları): public, kişisel veri yok. Go metni
 * `Accept-Language`'a göre seçer (tarayıcı istemcisi `<html lang>`'ı gönderir); sorgu anahtarı dili de taşır.
 */
export function useCurrentNotices(audience: ListCurrentNoticesAudience) {
  const locale = useLocale();
  const params = { audience };
  return useListCurrentNotices(params, {
    query: {
      queryKey: [...getListCurrentNoticesQueryKey(params), locale],
      select: (response) => okData(response).items,
    },
  });
}
