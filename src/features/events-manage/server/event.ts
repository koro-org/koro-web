import 'server-only';

import { notFound } from 'next/navigation';
import { cache } from 'react';

import { fetchMineVersioned } from '@/features/me/server/fetch';
import { openOrgPage } from '@/features/org/server/context';
import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import { isUuid } from '@/lib/ids';
import type { PanelKind } from '@/lib/routes';

/**
 * Yönetilen etkinlik (WEB-010): `getEvent` oturumla (yönetici görünümü: taslak, `online_url`, kapak kimliği) + ETag
 * (= `updateEvent`'in `If-Match`'i). İstek başına bir kez (React `cache`; layout ve sayfa paylaşır). Biçim dışı kimlik,
 * görünmeyen etkinlik ya da yoldaki org'a ait olmayan etkinlik 404 (adres tutarlılığı; yetki yine Go'da).
 */
export const loadManagedEvent = cache(async (orgId: string, eventId: string) => {
  if (!isUuid(eventId)) notFound();
  const found = await fetchMineVersioned<getEventResponse>(getGetEventUrl(eventId), {
    missing: [404],
  });
  if (!found || found.data.org.org_id !== orgId) notFound();
  return found;
});

/**
 * Etkinlik yönetimi sayfa/layout başı (`…/[org]/etkinlikler/[etkinlik]/…`): org bağlamı + yönetilen etkinlik +
 * etkinliğin panel yolları.
 */
export async function openEventPage(
  params: Promise<{ locale: string; org: string; etkinlik: string }>,
  kind: PanelKind,
) {
  const ctx = await openOrgPage(params, kind);
  const { etkinlik } = await params;
  const event = await loadManagedEvent(ctx.orgId, etkinlik);
  return { ctx, event, paths: ctx.paths.event(event.data.event_id) };
}
