import 'server-only';

import { notFound } from 'next/navigation';

import { eventPath } from '@/features/public/paths';
import { permanentRedirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

import { loadEvent } from './data';
import { eventKey, parseEventKey } from './key';
import type { EventView } from './view';

/**
 * Sayfa ve `generateMetadata` başında: `<id>-<slug>` anahtarını çözer, etkinliği yükler. Biçim dışı ya da yoksa
 * gerçek 404; slug eksik/eski ise kanonik adrese 308 (slug değişse de eski bağlantı çalışır).
 */
export async function requirePublicEvent(param: string, locale: Locale): Promise<EventView> {
  const key = parseEventKey(param);
  if (!key) notFound();
  const event = await loadEvent(key.eventId);
  if (!event) notFound();
  if (param !== eventKey(event.eventId, event.slug)) {
    permanentRedirect({ href: eventPath(event.eventId, event.slug), locale });
  }
  return event;
}
