import 'server-only';

import { notFound } from 'next/navigation';

import { eventPath } from '@/features/public/paths';
import { permanentRedirect, redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { hasSessionCookie } from '@/lib/api/server';
import { signedInEventPath } from '@/lib/routes';

import { loadEvent } from './data';
import { eventKey, parseEventKey } from './key';
import type { EventView } from './view';

/**
 * Sayfa ve `generateMetadata` başında: `<id>-<slug>` anahtarını çözer, etkinliği yükler. Biçim dışı ya da yoksa
 * gerçek 404; slug eksik/eski ise kanonik adrese 308 (slug değişse de eski bağlantı çalışır).
 *
 * Anonim okumada görünmeyen etkinlik (`university`/`members` görünürlüğü ya da gerçekten yok) için oturum cookie'si
 * varsa okur oturumlu, önbelleksiz görünüme (`(app)`, noindex) geçici yönlendirilir; orada Go oturumla karar verir
 * (görmeye yetkisi yoksa yine 404). Botlar cookie taşımaz: onlar için davranış değişmez (gerçek 404). Public önbellek
 * yalnız anonim yanıtı tutar (WEB-005).
 */
export async function requirePublicEvent(param: string, locale: Locale): Promise<EventView> {
  const key = parseEventKey(param);
  if (!key) notFound();
  const event = await loadEvent(key.eventId);
  if (!event) {
    if (await hasSessionCookie()) {
      redirect({ href: signedInEventPath(eventKey(key.eventId, key.slug ?? '')), locale });
    }
    notFound();
  }
  if (param !== eventKey(event.eventId, event.slug)) {
    permanentRedirect({ href: eventPath(event.eventId, event.slug), locale });
  }
  return event;
}
