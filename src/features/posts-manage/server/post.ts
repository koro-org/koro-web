import 'server-only';

import { notFound } from 'next/navigation';

import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { openOrgPage } from '@/features/org/server/context';
import {
  getListOrgEventsUrl,
  type listOrgEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import {
  type getPostManageResponse,
  getGetPostManageUrl,
} from '@/lib/api/generated/endpoints/feed/feed';
import type { EventRefDTO } from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';
import type { PanelKind } from '@/lib/routes';

import {
  type EventOption,
  isShareableEvent,
  toEventOption,
  toEventRefOption,
} from '../post-form-model';

/**
 * Yönetilen gönderi (WEB-011, BE-127): `getPostManage` oturumla — listedeki yönetim görünümünün tek gönderisi (durum,
 * kitle, ticari etiket, `dispatch_id`; kaldırılmış gönderide yalnız durum) + ETag (= `updatePost`'un `If-Match`'i).
 * Biçim dışı kimlik ve başka org'un gönderisi 404 (Go; yetki de Go'da).
 */
export async function openPostPage(
  params: Promise<{ locale: string; org: string; gonderi: string }>,
  kind: PanelKind,
) {
  const ctx = await openOrgPage(params, kind);
  const { gonderi } = await params;
  if (!isUuid(gonderi)) notFound();
  const post = await fetchMineVersioned<getPostManageResponse>(
    getGetPostManageUrl(ctx.orgId, gonderi),
    { missing: [404] },
  );
  if (!post) notFound();
  return { ctx, post };
}

/**
 * Etkinlik paylaşımında sayfanın verdiği etkinlikler: org'un yayımlanmış etkinliklerinden public olanlar (sözleşme:
 * "event_share: a published public event"; Go yine denetler), düzenleyen org'uyla. En çok 100. Başka kuruluşların
 * public etkinlikleri formda aranır (`EventPicker`, Q-24). Gönderiye bağlı etkinlik (`current`) bu listede yoksa (başka
 * kuruluşun ya da daha eski) seçenek olarak kalır; düzenleyeni gönderinin etkinlik özetinden (`EventRefDTO.org`,
 * BE-133: ek `getEvent` okuması yok; org okunamadıysa yalnız başlık).
 */
export async function loadEventOptions(
  orgId: string,
  current?: Pick<EventRefDTO, 'event_id' | 'title' | 'org'>,
): Promise<EventOption[]> {
  const page = await fetchMine<listOrgEventsResponse>(
    getListOrgEventsUrl(orgId, { status: ['published'], limit: 100 }),
  );
  const options = page.items.filter(isShareableEvent).map(toEventOption);
  if (current && !options.some((o) => o.value === current.event_id)) {
    options.unshift(toEventRefOption(current));
  }
  return options;
}
