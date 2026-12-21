'use client';

import { ExternalLinkIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { DurumCipi } from '@/components/koro/panel/panel-p2';
import {
  BolumBasligi,
  baglantiClassName,
  HataKutusu,
  ikincilClassName,
  TanimListesi,
} from '@/components/koro/panel/sayfa';
import { YanPanel } from '@/components/koro/panel/yan-panel';
import { SosyalBaglantilar } from '@/components/koro/sosyal-baglantilar';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { buttonVariants } from '@/components/ui/button';
import { SheetClose } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { WriteToHost } from '@/features/club-inquiries/components/write-to-host';
import { type InquiryAccess, isInquiryHost } from '@/features/club-inquiries/model';
import { clubSocialLinks, toClubView } from '@/features/clubs/view';
import { EVENT_CATEGORIES, EVENT_FORMATS } from '@/features/events/filters';
import { EVENT_PARAM } from '@/features/org/list';
import { toOrgView } from '@/features/orgs/view';
import { clubPath, eventPath, orgPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { browseOfferings } from '@/lib/api/generated/endpoints/catalog/catalog';
import { getClub } from '@/lib/api/generated/endpoints/directory/directory';
import { getEvent } from '@/lib/api/generated/endpoints/events/events';
import { getOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OfferingCardDTO } from '@/lib/api/generated/model';
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { formatMoney, formatRateBp } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { CALENDAR_TIME_ZONE, type CalendarEvent } from '../model';

/** Yan panelde gösterilen en çok paket (fazlası için "Paketlere git"). */
const OFFERING_LIMIT = 5;

/**
 * Etkinlik yan paneli (WEB-186; tasarım §6.2; `YanPanel` 440 px, dar ekranda tam genişlik). Bloklar: üst kısım (yaprak,
 * tarih ve saat, yer, kategori, biçim, durum, özet) · Kulüp (üniversite, sahiplenme, herkese açık bağlantılar) ·
 * Sponsorluk (yalnız yönetici: "Sponsorsun" takvim işaretinden, satıştaki paketler yalnız "Paket var" işaretliyse
 * `browseOfferings?event_id`) · Duyuru (Go `targetable` ise hedefli duyuru kısayolu; k16) · alt çubukta Kapat ve
 * "Etkinlik sayfası ↗".
 *
 * Kulüp bloğunda "Kulübe yaz" (WEB-189, `WriteToHost`) yalnız yazışma açıkken (`inquiries` verildiyse).
 *
 * İzleme bloğu ("İzlemeye al", aşama, sorumlu, sonraki adım, hızlı not) `tracking` yuvasına gelir (WEB-187,
 * `TrackingBlock`; çağıran verir). Takvim yanıtında olmayan özet, mekân adı ve `targetable` panel açılınca tek
 * `getEvent` okumasıyla gelir (WEB-188; okunamazsa yalnız o satırlar ve Duyuru bloğu çizilmez). Okumalar panel açıkken,
 * ham Orval fonksiyonuyla bellekte (`useEphemeralRead`; TanStack önbelleği yok); kişisel veri okunmaz (katılımcı, üye,
 * kulüp yöneticisinin adı yok).
 */
export function EventPanel({
  event,
  orgId,
  admin,
  tracking,
  inquiries,
  onClose,
}: {
  event: CalendarEvent | undefined;
  orgId: string;
  /** Satın alma ipucu (`companyAdminHint`): Sponsorluk bloğu yalnız yöneticide. */
  admin: boolean;
  /** İzleme bloğunun yuvası (WEB-187). */
  tracking?: ReactNode;
  /** Kurumlar arası yazışma açıksa şirketin yazabilme ipucu (WEB-189); kapalıyken yok. */
  inquiries?: InquiryAccess;
  onClose: () => void;
}) {
  const t = useTranslations('company.calendar.panel');
  const tShell = useTranslations('koro.panelSayfa');
  return (
    <YanPanel
      open={Boolean(event)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={event?.title ?? ''}
      description={event?.host.name}
      footer={
        event ? (
          <>
            <SheetClose asChild>
              <button
                type="button"
                autoFocus
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {tShell('close')}
              </button>
            </SheetClose>
            <Link
              href={eventPath(event.id, event.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: 'sm' })}
            >
              {t('eventPage')}
              <ExternalLinkIcon aria-hidden="true" />
              <span className="sr-only">{` (${t('newTab')})`}</span>
            </Link>
          </>
        ) : null
      }
    >
      {event ? (
        <PanelBody
          key={event.id}
          event={event}
          orgId={orgId}
          admin={admin}
          tracking={tracking}
          inquiries={inquiries}
        />
      ) : null}
    </YanPanel>
  );
}

/** Takvim yanıtında olmayan ayrıntılar (`getEvent`; herkese açık etkinlik sayfasının okuduğu alanlar). */
type EventDetails = { summary?: string; locationName?: string; targetable: boolean };

function PanelBody({
  event,
  orgId,
  admin,
  tracking,
  inquiries,
}: {
  event: CalendarEvent;
  orgId: string;
  admin: boolean;
  tracking?: ReactNode;
  inquiries?: InquiryAccess;
}) {
  const details = useEphemeralRead<EventDetails>(`event:${event.id}`, async (signal) => {
    const dto = okData(await getEvent(event.id, { signal, ...NO_STORE }));
    return {
      ...(dto.summary ? { summary: dto.summary } : {}),
      ...(dto.location_name ? { locationName: dto.location_name } : {}),
      targetable: dto.targetable,
    };
  });
  return (
    <>
      <EventSummary event={event} details={details.data} />
      {tracking}
      <HostSection event={event} orgId={orgId} inquiries={inquiries} />
      {admin ? <SponsorshipSection event={event} orgId={orgId} /> : null}
      {details.data?.targetable ? <AudienceSection orgId={orgId} /> : null}
    </>
  );
}

function EventSummary({ event, details }: { event: CalendarEvent; details?: EventDetails }) {
  const t = useTranslations('company.calendar');
  const tEvents = useTranslations('events');
  const format = useFormatter();
  const category = EVENT_CATEGORIES.find((c) => c === event.category);
  const eventFormat = EVENT_FORMATS.find((f) => f === event.format);
  const when = format.dateTimeRange(new Date(event.startsAt), new Date(event.endsAt), {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: CALENDAR_TIME_ZONE,
  });
  const place =
    event.format === 'online'
      ? t('online')
      : [details?.locationName, event.city].filter(Boolean).join(', ') || undefined;
  return (
    <section aria-label={t('panel.summary')} className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <TakvimYapragi date={event.startsAt} timeZone={CALENDAR_TIME_ZONE} size="sm" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="m-0 font-semibold">{when}</p>
          {place ? <p className={ikincilClassName}>{place}</p> : null}
          {event.status !== 'published' ? (
            <DurumCipi ton="notr">{t(`status.${event.status}`)}</DurumCipi>
          ) : null}
        </div>
      </div>
      <TanimListesi duzen="satir">
        <div>
          <dt>{t('panel.category')}</dt>
          <dd>{category ? tEvents(`categories.${category}`) : event.category}</dd>
        </div>
        <div>
          <dt>{t('panel.format')}</dt>
          <dd>{eventFormat ? tEvents(`formats.${eventFormat}`) : event.format}</dd>
        </div>
      </TanimListesi>
      {details?.summary ? <p className="m-0 panel-govde">{details.summary}</p> : null}
    </section>
  );
}

function SectionLoading() {
  const t = useTranslations('koro.panelSayfa');
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <span className="sr-only">{t('loadingText')}</span>
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-4 w-2/5" />
    </div>
  );
}

function SectionError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('company.calendar.panel');
  return (
    <HataKutusu
      small
      title={t('loadError')}
      action={
        <button
          type="button"
          onClick={onRetry}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {t('retry')}
        </button>
      }
    />
  );
}

type HostInfo = {
  name: string;
  href?: string;
  university?: string;
  /** Kulüp sahiplenilmemiş: Koro'da yönetilmiyor (iletişim yalnız herkese açık bağlantılarla). */
  unclaimed: boolean;
  links: { network: string; url: string }[];
};

/** Düzenleyen kurum: kulüpte `getClub` (üniversite, sahiplenme, sosyal bağlantılar), öteki türde `getOrg` (web sitesi). */
function HostSection({
  event,
  orgId,
  inquiries,
}: {
  event: CalendarEvent;
  orgId: string;
  inquiries?: InquiryAccess;
}) {
  const t = useTranslations('company.calendar.panel');
  const tSocial = useTranslations('clubs');
  const { host } = event;
  const read = useEphemeralRead<HostInfo>(`host:${host.orgId}`, async (signal) => {
    if (host.kind === 'club') {
      const club = toClubView(okData(await getClub(host.orgId, { signal, ...NO_STORE })));
      return {
        name: club.org.name,
        href: clubPath(club.org.slug),
        university: club.university.name,
        unclaimed: !club.claimed,
        links: clubSocialLinks(club),
      };
    }
    const org = toOrgView(okData(await getOrg(host.orgId, { signal, ...NO_STORE })));
    return {
      name: org.name,
      ...(host.slug ? { href: orgPath(host.kind, host.slug) } : {}),
      unclaimed: false,
      links: org.websiteUrl ? [{ network: 'website', url: org.websiteUrl }] : [],
    };
  });
  return (
    <section aria-labelledby="takvim-panel-kurum" className="flex flex-col gap-2 border-t pt-4">
      <BolumBasligi id="takvim-panel-kurum">{t('host')}</BolumBasligi>
      {read.isPending ? (
        <SectionLoading />
      ) : read.isError || !read.data ? (
        <SectionError onRetry={read.refetch} />
      ) : (
        <>
          <p className="m-0 font-semibold">
            {read.data.href ? (
              <Link
                href={read.data.href}
                target="_blank"
                rel="noopener noreferrer"
                className={baglantiClassName}
              >
                {read.data.name}
                <span className="sr-only">{` (${t('newTab')})`}</span>
              </Link>
            ) : (
              read.data.name
            )}
          </p>
          {read.data.university ? <p className={ikincilClassName}>{read.data.university}</p> : null}
          {read.data.unclaimed && !inquiries ? (
            <p className={ikincilClassName}>{t('unclaimed')}</p>
          ) : null}
          {read.data.links.length > 0 ? (
            <SosyalBaglantilar links={read.data.links} label={tSocial('social')} />
          ) : (
            <p className={ikincilClassName}>{t('noLinks')}</p>
          )}
          {inquiries && isInquiryHost(host.kind) ? (
            <WriteToHost
              orgId={orgId}
              host={{ kind: host.kind, managed: !read.data.unclaimed }}
              target={{ event_id: event.id }}
              access={inquiries}
            />
          ) : null}
        </>
      )}
    </section>
  );
}

type Sponsorship = { offerings: OfferingCardDTO[]; more: boolean };

/**
 * Sponsorluk (yalnız yönetici; recruiter'da blok yok, Go zaten satın almayı reddeder). "Sponsorsun" takvimin
 * işaretinden (WEB-188: canlı siparişin kalemi var) → Siparişler sayfasının etkinlik süzgecine bağlantı (BE-199).
 * Satıştaki paketler (ad, KDV hariç fiyat; tutar Go'nun kuruşu, yalnız `formatMoney`) yalnız "Paket var" işaretliyse
 * okunur; işaret yoksa "satışta paket yok" okumasız yazılır. İşaret gelmediyse (eski sunucu) paketler okunur.
 */
function SponsorshipSection({ event, orgId }: { event: CalendarEvent; orgId: string }) {
  const t = useTranslations('company.calendar.panel');
  const paths = orgPanelPaths('company', orgId);
  return (
    <section
      aria-labelledby="takvim-panel-sponsorluk"
      className="flex flex-col gap-2 border-t pt-4"
    >
      <BolumBasligi id="takvim-panel-sponsorluk">{t('sponsorship')}</BolumBasligi>
      {event.sponsored ? (
        <p className="m-0">
          <Link
            href={{ pathname: paths.company.orders, query: { [EVENT_PARAM]: event.id } }}
            className={baglantiClassName}
          >
            {t('ordered')}
          </Link>
        </p>
      ) : null}
      {event.hasOpenOfferings === false ? (
        <p className={ikincilClassName}>{t('noOfferings')}</p>
      ) : (
        <OfferingList eventId={event.id} orgId={orgId} />
      )}
    </section>
  );
}

function OfferingList({ eventId, orgId }: { eventId: string; orgId: string }) {
  const t = useTranslations('company.calendar.panel');
  const tCatalog = useTranslations('purchases.catalog');
  const paths = orgPanelPaths('company', orgId);
  const read = useEphemeralRead<Sponsorship>(`sponsorship:${eventId}`, async (signal) => {
    const offerings = okData(
      await browseOfferings(
        { event_id: eventId, limit: OFFERING_LIMIT + 1 },
        { signal, ...NO_STORE },
      ),
    );
    return {
      offerings: offerings.items.slice(0, OFFERING_LIMIT),
      more: offerings.items.length > OFFERING_LIMIT || Boolean(offerings.next_cursor),
    };
  });
  if (read.isPending) return <SectionLoading />;
  if (read.isError || !read.data) return <SectionError onRetry={read.refetch} />;
  return (
    <>
      {read.data.offerings.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {read.data.offerings.map((o) => (
            <li
              key={o.offering_id}
              className="relative flex min-w-0 flex-col gap-0.5 rounded-xl px-3 py-2.5 ring-1 ring-border ring-inset has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring"
            >
              <Link
                href={paths.offering(o.offering_id)}
                className="font-semibold text-foreground no-underline outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] hover:text-primary"
              >
                {o.title}
              </Link>
              <span className="tabular-nums">
                {formatMoney(o.unit_price_amount, o.currency)}{' '}
                <span className={cn(ikincilClassName, 'inline')}>
                  {tCatalog('vatNote', { vat: formatRateBp(o.vat_rate_bp) })}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={ikincilClassName}>{t('noOfferings')}</p>
      )}
      {read.data.more ? (
        <p className="m-0">
          <Link href={paths.offerings} className={baglantiClassName}>
            {t('allOfferings')}
          </Link>
        </p>
      ) : null}
    </>
  );
}

/**
 * Hedefli duyuru kısayolu (k16: herkese açık, hassas olmayan, son 365 gün ya da ileri tarihli; karar Go'nun `targetable`
 * bayrağı). Duyuru yaz sihirbazı etkinlik ön seçimi almıyor: kitle adımında bu etkinlik seçilir (ipucu metni).
 */
function AudienceSection({ orgId }: { orgId: string }) {
  const t = useTranslations('company.calendar.panel');
  const paths = orgPanelPaths('company', orgId);
  return (
    <section aria-labelledby="takvim-panel-duyuru" className="flex flex-col gap-2 border-t pt-4">
      <BolumBasligi id="takvim-panel-duyuru">{t('audience')}</BolumBasligi>
      <p className={ikincilClassName}>{t('audienceHint')}</p>
      <p className="m-0">
        <Link
          href={paths.newTargetedPost}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {t('audienceAction')}
        </Link>
      </p>
    </section>
  );
}
