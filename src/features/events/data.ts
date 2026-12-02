import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getGetEventUrl, getListEventsUrl } from '@/lib/api/generated/endpoints/events/events';
import type { EventCardList, EventDTO, ListEventsParams } from '@/lib/api/generated/model';
import { eventPageTags, orgTag, SITEMAP_TAG } from '@/lib/cache-tags';
import { serverEnv } from '@/lib/env';

import { type EventCardView, type EventView, toEventCards, toEventView } from './view';

/**
 * Etkinlik ayrıntısı (`getEvent`, anonim). Önbellek anahtarı etkinlik kimliği; etiketler
 * `eventPageTags(slug, düzenleyen)`: Go etkinlik değişince `event:<slug>` (slug değiştiyse eskisini de),
 * düzenleyen org değişince org etiketini gönderir.
 */
export async function loadEvent(eventId: string): Promise<EventView | null> {
  'use cache';
  const dto = await fetchPublic<EventDTO>(getGetEventUrl(encodeURIComponent(eventId)));
  const view = dto ? toEventView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN) : null;
  if (!dto || !view) {
    cacheLife('minutes');
    return null;
  }
  cacheTag(...eventPageTags(dto.slug, dto.org));
  return view;
}

export type EventListPage = { items: EventCardView[]; nextCursor?: string };

async function listEvents(url: string): Promise<EventListPage | null> {
  const page = await fetchPublic<EventCardList>(url, { missing: LIST_MISSING });
  if (!page) return null;
  return {
    items: toEventCards(page.items, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN),
    nextCursor: page.next_cursor || undefined,
  };
}

export type EventListQuery = Omit<ListEventsParams, 'limit' | 'cursor' | 'sort'>;

/**
 * Yaklaşan public etkinlikler (Go varsayılanı: bitmemiş, en yakın başlangıç önce). Yayın/iptalde Go `sitemap`
 * etiketini gönderir; kart alanları (başlık vb.) için kısa ömür. Süzgeç önbellek anahtarına girer (`use cache`
 * bağımsız değişkenleri), etiket her süzgeçte aynı: yenileme hepsini kapsar.
 */
export async function loadEventList(
  cursor?: string,
  limit = 25,
  query: EventListQuery = {},
): Promise<EventListPage | null> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  return listEvents(getListEventsUrl({ ...query, limit, cursor }));
}

/** Bir org'un yaklaşan etkinlikleri (kulüp sayfası). Go etkinlik değişince düzenleyen org etiketini de gönderir. */
export async function loadOrgEvents(
  org: { orgId: string; kind: string; slug: string },
  limit = 10,
): Promise<EventCardView[]> {
  'use cache';
  const tag = orgTag(org.kind, org.slug);
  if (tag) cacheTag(tag);
  else cacheLife('minutes');
  const page = await listEvents(getListEventsUrl({ org_id: [org.orgId], limit }));
  return page?.items ?? [];
}
