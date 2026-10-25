import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { PublicImage } from '@/features/public/components/public-image';
import { labelOr } from '@/features/public/labels';
import { orgPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';
import { Link } from '@/i18n/navigation';

import { eventJsonLd } from '../seo';
import { type EventView, offersRegistration } from '../view';
import { EventTime } from './event-time';
import { RichText } from './rich-text';

/**
 * Etkinlik sayfası (stilsiz semantik HTML). Public sayfada (`url` verilir) yapılandırılmış veri de basılır; oturumlu
 * görünümde (WEB-005, `university`/`members`) basılmaz. `action` kayıt eyleminin yeridir (public sayfada oturuma göre
 * giriş bağlantısı ya da kayıt formu, `RegistrationAction`); `onlineUrl` yalnız Go onu oturumlu okura verdiyse.
 */
export async function EventDetails({
  event,
  url,
  organizerUrl,
  action,
  onlineUrl,
}: {
  event: EventView;
  url?: string;
  organizerUrl?: string;
  action?: ReactNode;
  onlineUrl?: string;
}) {
  const t = await getTranslations('events');
  const categories = await getTranslations('events.categories');
  const organizerPath = orgPath(event.organizer.kind, event.organizer.slug);
  const online = event.format !== 'in_person' ? safeExternalUrl(onlineUrl) : undefined;
  const place = [event.locationName, event.address, event.city].filter(Boolean).join(', ');
  const notes = [
    event.capacity ? t('capacity', { count: event.capacity }) : null,
    event.capacity && event.waitlistEnabled ? t('waitlist') : null,
    event.registrationMode === 'manual' ? t('registrationManual') : null,
  ].filter((n): n is string => n !== null);
  return (
    <main id="main">
      {url ? <JsonLd data={eventJsonLd(event, url, organizerUrl)} /> : null}
      <article>
        <header>
          {event.coverUrl ? (
            <PublicImage src={event.coverUrl} alt={t('coverAlt', { title: event.title })} />
          ) : null}
          <h1>{event.title}</h1>
          {event.summary ? <p>{event.summary}</p> : null}
        </header>
        {event.status === 'cancelled' ? (
          <section role="status" aria-labelledby="event-cancelled">
            <p id="event-cancelled">{t('cancelled')}</p>
            {event.cancelReason ? (
              <p>
                {t('cancelReason')}: {event.cancelReason}
              </p>
            ) : null}
          </section>
        ) : null}
        {event.status === 'completed' ? <p role="status">{t('completed')}</p> : null}

        <dl>
          <dt>{t('startsAt')}</dt>
          <dd>
            <EventTime value={event.startsAt} timeZone={event.timeZone} />
          </dd>
          <dt>{t('endsAt')}</dt>
          <dd>
            <EventTime value={event.endsAt} timeZone={event.timeZone} />
          </dd>
          <dt>{t('format')}</dt>
          <dd>{t(`formats.${event.format}`)}</dd>
          {event.format !== 'online' && place ? (
            <>
              <dt>{t('where')}</dt>
              <dd>
                <address>{place}</address>
              </dd>
            </>
          ) : null}
          <dt>{t('category')}</dt>
          <dd>{labelOr(categories, event.category)}</dd>
          <dt>{t('organizer')}</dt>
          <dd>
            {organizerPath ? (
              <Link href={organizerPath}>{event.organizer.name}</Link>
            ) : (
              event.organizer.name
            )}
          </dd>
        </dl>
        {event.format !== 'in_person' && !online ? <p>{t('onlineNote')}</p> : null}
        {online ? (
          <p>
            {t('onlineLink')}: <ExternalLink href={online}>{online}</ExternalLink>
          </p>
        ) : null}

        {event.description.length > 0 ? (
          <section aria-labelledby="event-description">
            <h2 id="event-description">{t('description')}</h2>
            <RichText blocks={event.description} />
          </section>
        ) : null}

        <section aria-labelledby="event-registration">
          <h2 id="event-registration">{t('registration')}</h2>
          {event.requiresRegistration ? (
            <>
              {notes.length > 0 ? (
                <ul>
                  {notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : null}
              {event.registrationOpensAt || event.registrationClosesAt ? (
                <dl>
                  {event.registrationOpensAt ? (
                    <>
                      <dt>{t('registrationOpens')}</dt>
                      <dd>
                        <EventTime value={event.registrationOpensAt} timeZone={event.timeZone} />
                      </dd>
                    </>
                  ) : null}
                  {event.registrationClosesAt ? (
                    <>
                      <dt>{t('registrationCloses')}</dt>
                      <dd>
                        <EventTime value={event.registrationClosesAt} timeZone={event.timeZone} />
                      </dd>
                    </>
                  ) : null}
                </dl>
              ) : null}
            </>
          ) : (
            <p>{t('registrationNotRequired')}</p>
          )}
          {offersRegistration(event) && action ? <div>{action}</div> : null}
        </section>
      </article>
    </main>
  );
}
