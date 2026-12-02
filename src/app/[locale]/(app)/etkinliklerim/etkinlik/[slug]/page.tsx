import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { EventDetails } from '@/features/events/components/event-details';
import { eventKey, parseEventKey } from '@/features/events/key';
import { toSignedInEventView } from '@/features/events/view';
import { fetchMine } from '@/features/me/server/fetch';
import { eventPath } from '@/features/public/paths';
import { EventRegistration } from '@/features/registration/components/event-registration';
import { redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import { signedInEventPath } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; slug: string }> };

/**
 * Oturumlu etkinlik görünümü (WEB-005): anonim okumada görünmeyen `university`/`members` etkinlikleri. Public sayfa
 * oturum cookie'si görünce buraya yönlendirir. Okuma **oturumla ve önbelleksiz** (`serverFetch`); görünürlük kararı
 * Go'da (yetkisizse 404). `noindex` (`(app)` düzeni), yapılandırılmış veri yok. Etkinlik public ise public sayfaya
 * döner (tek kanonik adres); kayıt durumu aynı yanıttaki `my_registration`'dan. Görünüm public sayfayla aynı bileşen
 * (`EventDetails`, D şablonu; WEB-099), JSON-LD ve paylaş simgesi olmadan.
 */
/** İstek başına bir okuma (metadata + sayfa); React `cache` yalnız bu isteğin ömrüdür, "use cache" değil. */
const loadEvent = cache((eventId: string) =>
  fetchMine<getEventResponse>(getGetEventUrl(eventId), { missing: [404] }),
);

async function resolve(params: Props['params']) {
  const locale = await initLocale(params);
  const { slug } = await params;
  const key = parseEventKey(slug);
  if (!key) notFound();
  const dto = await loadEvent(key.eventId);
  if (!dto) notFound();
  if (dto.visibility === 'public') redirect({ href: eventPath(dto.event_id, dto.slug), locale });
  const view = toSignedInEventView(dto);
  if (!view) notFound();
  const canonical = eventKey(dto.event_id, dto.slug);
  if (slug !== canonical) redirect({ href: signedInEventPath(canonical), locale });
  return { dto, view };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { view } = await resolve(params);
  return { title: view.title };
}

export default async function Page({ params }: Props) {
  const { dto, view } = await resolve(params);
  return (
    <EventDetails
      event={view}
      onlineUrl={dto.online_url}
      action={(cta) => (
        <EventRegistration eventId={dto.event_id} registration={dto.my_registration} {...cta} />
      )}
    />
  );
}
