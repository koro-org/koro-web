import { getTranslations } from 'next-intl/server';
import { Suspense, type ReactNode } from 'react';

import { ArriveWhole } from '@/components/shell/arrive-whole';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { Spinner } from '@/components/ui/spinner';
import { EventTime } from '@/features/events/components/event-time';
import { EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  contactRequestPath,
  MESSAGES_PATH,
  TICKETS_PATH,
  ticketPath,
  PRIVACY_SETTINGS_PATH,
} from '@/lib/routes';
import { cn } from '@/lib/utils';

import {
  loadPendingContactRequests,
  loadPrivacySummary,
  loadUpcomingRegistrations,
} from '../server/summary';

type CardFrame = {
  id: string;
  title: string;
  className?: string;
  more?: { href: string; label: string };
  /** Satır sayısı henüz bilinmiyor (yükleniyor): altındaki kartlar bekler (`data-sirali`, globals.css). */
  pending?: boolean;
};

const LIST_CLASS = 'mb-3 grid list-none gap-3 p-0';
/** Geniş ekranda ilk kartın yanında durur, onun uzunluğunu beklemez. */
const REQUESTS_CARD_CLASS = 'md:animate-none!';
const PRIVACY_CARD_CLASS = 'md:col-span-2';

function SummaryCard({
  id,
  title,
  className,
  more,
  pending,
  children,
}: CardFrame & { children: ReactNode }) {
  return (
    <SectionCard
      aria-labelledby={id}
      className={cn('min-w-0', className)}
      data-uzunluk={pending ? 'belirsiz' : undefined}
    >
      <h2 id={id}>{title}</h2>
      {children}
      {more ? (
        <p className="mb-0 text-sm">
          <Link href={more.href}>{more.label}</Link>
        </p>
      ) : null}
    </SectionCard>
  );
}

async function FailedNotice() {
  const t = await getTranslations('profile.dashboard.summary');
  return (
    <Notice role="status" className="mb-3">
      {t('failed')}
    </Notice>
  );
}

async function UpcomingRegistrations() {
  const [t, tEvents, result] = await Promise.all([
    getTranslations('profile.dashboard.summary'),
    getTranslations('myEvents'),
    loadUpcomingRegistrations(),
  ]);
  return (
    <SummaryCard
      id="summary-registrations"
      title={t('registrationsTitle')}
      more={{ href: TICKETS_PATH, label: t('allRegistrations') }}
    >
      {result.failed ? (
        <FailedNotice />
      ) : result.data.items.length === 0 ? (
        <>
          <p>{t('registrationsEmpty')}</p>
          <Link
            href={EVENTS_PATH}
            className={buttonVariants({ variant: 'outline', className: 'mb-3' })}
          >
            {t('browseEvents')}
          </Link>
        </>
      ) : (
        <ul className={LIST_CLASS}>
          {result.data.items.map((r) => (
            <li key={r.registration_id} className="min-w-0">
              <Link href={ticketPath(r.registration_id)}>{r.event.title}</Link>
              <p className="mb-1 text-sm text-muted-foreground">
                <EventTime value={r.event.starts_at} timeZone={r.event.display_timezone} />
              </p>
              <p className="mb-0 flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={statusBadgeVariant(r.status)}>
                  {tEvents(`statuses.${r.status}`)}
                </Badge>
                {r.event.status === 'cancelled' ? (
                  <Badge variant="destructive">{tEvents('eventCancelled')}</Badge>
                ) : null}
                {r.ticket_available ? (
                  <Link href={ticketPath(r.registration_id)}>{tEvents('ticketLink')}</Link>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </SummaryCard>
  );
}

async function PendingContactRequests() {
  const [t, tMessages, result] = await Promise.all([
    getTranslations('profile.dashboard.summary'),
    getTranslations('messages'),
    loadPendingContactRequests(),
  ]);
  return (
    <SummaryCard
      id="summary-requests"
      title={t('requestsTitle')}
      className={REQUESTS_CARD_CLASS}
      more={{ href: MESSAGES_PATH, label: t('allRequests') }}
    >
      {result.failed ? (
        <FailedNotice />
      ) : result.data.items.length === 0 ? (
        <p>{t('requestsEmpty')}</p>
      ) : (
        <ul className={LIST_CLASS}>
          {result.data.items.map((r) => (
            <li key={r.request_id} className="min-w-0">
              <Link href={contactRequestPath(r.request_id)}>{r.subject}</Link>
              <p className="mb-0 text-sm text-muted-foreground">
                {r.company.name} · {tMessages('expiresAt')} <EventTime value={r.expires_at} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </SummaryCard>
  );
}

async function PrivacyStatus({ isMinor }: { isMinor: boolean }) {
  const [t, tPrivacy, result] = await Promise.all([
    getTranslations('profile.dashboard.summary'),
    getTranslations('privacy.settings'),
    loadPrivacySummary(),
  ]);
  const onOff = (on: boolean) => (
    <Badge variant={on ? 'default' : 'outline'}>{on ? t('on') : t('off')}</Badge>
  );
  const unverified = !result.failed && result.data === null;
  return (
    <SummaryCard
      id="summary-privacy"
      title={t('privacyTitle')}
      className={PRIVACY_CARD_CLASS}
      more={unverified ? undefined : { href: PRIVACY_SETTINGS_PATH, label: t('privacyLink') }}
    >
      {result.failed ? (
        <FailedNotice />
      ) : result.data === null ? (
        <p>{t('privacyUnverified')}</p>
      ) : (
        <DescriptionList>
          <dt>{tPrivacy('discoverable')}</dt>
          <dd>{onOff(result.data.discoverable)}</dd>
          <dt>{tPrivacy('showContact')}</dt>
          <dd>{onOff(result.data.show_contact_on_grant)}</dd>
          <dt>{tPrivacy('showClubs')}</dt>
          <dd>{onOff(result.data.show_clubs_on_grant)}</dd>
          <dt>{tPrivacy('recommendation')}</dt>
          <dd>
            {tPrivacy(`recommendationOptions.${result.data.recommendation_choice}`, {
              minor: String(isMinor),
            })}
          </dd>
          <dt>{tPrivacy('ranking')}</dt>
          <dd>{tPrivacy(`rankingOptions.${result.data.activity_ranking_choice}`)}</dd>
        </DescriptionList>
      )}
    </SummaryCard>
  );
}

/**
 * Öğrenci paneli özeti: yaklaşan kayıtlar, yanıt bekleyen iletişim talepleri, gizlilik durumu ve ilgili sayfalara
 * bağlantılar (var olan uçlar). Her kart kendi `<Suspense>` deliğinde ve kendi hatasını taşır: yavaş ya da düşen uç
 * öteki kartları ve paneli bekletmez, düşürmez. Kartlar sırayla görünür (`data-sirali`, WEB-214): üsttekinin satır
 * sayısı gelmeden alttaki çizilip sonra aşağı kaymaz; yavaş uç en çok 2 sn bekletir. Kişisel veri: `fetchMine`
 * (no-store), "use cache" yok.
 */
export async function StudentSummary({ isMinor }: { isMinor: boolean }) {
  const t = await getTranslations('profile.dashboard.summary');
  const loading = (title: string, id: string, className?: string) => (
    <SummaryCard id={id} title={title} className={className} pending>
      <Spinner label={t('loading')} />
    </SummaryCard>
  );
  return (
    <div data-sirali className="grid items-start gap-x-6 md:grid-cols-2">
      <Suspense fallback={loading(t('registrationsTitle'), 'summary-registrations')}>
        <ArriveWhole>
          <UpcomingRegistrations />
        </ArriveWhole>
      </Suspense>
      <Suspense fallback={loading(t('requestsTitle'), 'summary-requests', REQUESTS_CARD_CLASS)}>
        <ArriveWhole>
          <PendingContactRequests />
        </ArriveWhole>
      </Suspense>
      <Suspense fallback={loading(t('privacyTitle'), 'summary-privacy', PRIVACY_CARD_CLASS)}>
        <ArriveWhole>
          <PrivacyStatus isMinor={isMinor} />
        </ArriveWhole>
      </Suspense>
    </div>
  );
}
