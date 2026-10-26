import 'server-only';

import { notFound } from 'next/navigation';

import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { openOrgPage } from '@/features/org/server/context';
import {
  getListOrgEventsUrl,
  type listOrgEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { type getPostResponse, getGetPostUrl } from '@/lib/api/generated/endpoints/feed/feed';
import { isUuid } from '@/lib/ids';
import type { PanelKind } from '@/lib/routes';

import type { EventOption } from '../components/post-fields';

/**
 * Düzenlenen gönderi (WEB-011): `getPost` oturumla (yazar org'un yazarları taslak/incelemede/gizlenen gönderiyi de
 * okur) + ETag (= `updatePost`'un `If-Match`'i). Biçim dışı kimlik, görünmeyen ya da kaldırılmış gönderi, yoldaki
 * org'un olmayan gönderi 404 (adres tutarlılığı; yetki yine Go'da).
 */
export async function openPostPage(
  params: Promise<{ locale: string; org: string; gonderi: string }>,
  kind: PanelKind,
) {
  const ctx = await openOrgPage(params, kind);
  const { gonderi } = await params;
  if (!isUuid(gonderi)) notFound();
  const post = await fetchMineVersioned<getPostResponse>(getGetPostUrl(gonderi), {
    missing: [404],
  });
  if (!post || post.data.author.org_id !== ctx.orgId) notFound();
  return { ctx, post };
}

/**
 * Etkinlik paylaşımında seçilebilecek etkinlikler: org'un yayımlanmış etkinliklerinden public olanlar (sözleşme:
 * "event_share: a published public event"; Go yine denetler). En çok 100; daha eskisi listede yoksa bile gönderide
 * bağlı etkinlik (`current`) seçenek olarak kalır.
 */
export async function loadEventOptions(
  orgId: string,
  current?: { event_id: string; title: string },
): Promise<EventOption[]> {
  const page = await fetchMine<listOrgEventsResponse>(
    getListOrgEventsUrl(orgId, { status: ['published'], limit: 100 }),
  );
  const options = page.items
    .filter((e) => e.visibility === 'public')
    .map((e) => ({ value: e.event_id, label: e.title }));
  if (current && !options.some((o) => o.value === current.event_id)) {
    options.unshift({ value: current.event_id, label: current.title });
  }
  return options;
}
