import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';

import { loadClub } from '@/features/clubs/data';
import { EventDetails } from '@/features/events/components/event-details';
import { requirePublicEvent } from '@/features/events/resolve';
import { eventDescription } from '@/features/events/seo';
import { OrgActions } from '@/features/follows/components/org-actions';
import { OnlineJoin } from '@/features/registration/components/online-join';
import { RegistrationAction } from '@/features/registration/components/registration-action';
import { eventPath, orgPath } from '@/features/public/paths';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';

/** `slug` segmenti etkinlik anahtarıdır: `<event_id>-<slug>` (`@/features/events/key`, WEB-003 kararı). */
type Props = { params: Promise<{ locale: string; slug: string }> };

/**
 * Public etkinlik sayfası (D şablonu, WEB-099). Veri cookie'siz ve önbellekli: `cacheTag(...eventPageTags(slug, düzenleyen))`;
 * düzenleyen org adı/doğrulaması değişince de yenilenir. Anonim okumada yalnız `public` etkinlik görünür. Kayıt
 * eylemi (`RegistrationAction`) ve onaylı katılımcının toplantı bağlantısı (`OnlineJoin`, WEB-175 K01) önbellek dışı
 * `<Suspense>` delikleridir: oturumlu veri önbelleğe karışmaz.
 */
async function resolveEvent(params: Props['params']) {
  const locale = await initLocale(params);
  const { slug } = await params;
  return { locale, event: await requirePublicEvent(slug, locale) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, event } = await resolveEvent(params);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: eventPath(event.eventId, event.slug),
    locale,
    title: event.title,
    description:
      eventDescription(event) ??
      t('events.metaDescription', { organizer: event.organizer.name, title: event.title }),
    siteName: t('common.appName'),
    ...(event.coverUrl ? { image: { url: event.coverUrl, kind: 'cover' as const } } : {}),
  });
}

export default async function Page({ params }: Props) {
  const { locale, event } = await resolveEvent(params);
  const base = siteUrl();
  const organizer = orgPath(event.organizer.kind, event.organizer.slug);
  const path = eventPath(event.eventId, event.slug);
  // Düzenleyen kulübün kartı (önbellekli): amblem, tik, üniversite ve "Düzenleyen" bölümü; okunamazsa yalnız ad.
  const club =
    event.organizer.kind === 'club'
      ? await loadClub(event.organizer.orgId).catch((err: unknown) => {
          unstable_rethrow(err);
          return null;
        })
      : null;
  return (
    <EventDetails
      event={event}
      url={absoluteUrl(path, locale, base)}
      organizerUrl={organizer ? absoluteUrl(organizer, locale, base) : undefined}
      {...(club ? { club } : {})}
      follow={
        club && !club.org.suspended ? (
          <OrgActions
            orgId={club.org.orgId}
            joinable={false}
            returnPath={path}
            pageOrgIds={[club.org.orgId]}
          />
        ) : undefined
      }
      online={event.format !== 'in_person' ? <OnlineJoin eventId={event.eventId} /> : undefined}
      action={(cta) => <RegistrationAction eventId={event.eventId} returnPath={path} {...cta} />}
    />
  );
}
