import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { EventDetails } from '@/features/events/components/event-details';
import { eventKey, parseEventKey } from '@/features/events/key';
import { toSignedInEventView } from '@/features/events/view';
import { fetchMine } from '@/features/me/server/fetch';
import { eventPath } from '@/features/public/paths';
import { OnlineJoinLink } from '@/features/registration/components/online-join';
import { ViewerRegistrationView } from '@/features/registration/components/registration-action';
import { onlineUrlOf, viewerFromEvent } from '@/features/registration/viewer-state';
import { redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import { type getEventResponse, getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import { signedInEventPath } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; slug: string }> };

/**
 * Oturumlu etkinlik görünümü (WEB-005): anonim okumada görünmeyen `university`/`members` etkinlikleri. Public sayfa
 * oturum cookie'si görünce buraya yönlendirir. Okuma **oturumla ve önbelleksiz** (`serverFetch`); görünürlük kararı
 * Go'da (yetkisizse 404). `noindex` (`(app)` düzeni), yapılandırılmış veri yok. Etkinlik public ise public sayfaya
 * döner (tek kanonik adres); kayıt durumu aynı yanıttaki `my_registration`'dan, kayıt penceresi istek anından
 * (`viewerFromEvent`, public sayfanın deliğiyle aynı karar; WEB-175). Görünüm public sayfayla aynı bileşen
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
  // Okuma oturumla yapıldı (istek anı): kayıt penceresi ve iptal süresi şimdiye göre.
  const viewer = viewerFromEvent(dto, new Date().getTime());
  if (!viewer.signedIn) notFound();
  return (
    <EventDetails
      event={view}
      online={<OnlineJoinLink url={onlineUrlOf(dto)} />}
      action={(cta) => <ViewerRegistrationView viewer={viewer} eventId={dto.event_id} {...cta} />}
    />
  );
}
