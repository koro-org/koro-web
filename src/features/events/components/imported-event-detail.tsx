import { CalendarIcon, MapPinIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { type EtkinlikKaynagi, KaynakSatiri, safeHttpUrl } from '@/components/koro/kaynak';
import { labelOr } from '@/features/public/labels';
import { EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { SOURCES_PATH } from '@/lib/routes';

import { formatEventStart, formatEventWhen } from '../detail';
import { EventDetailLayout } from './event-detail-layout';
import { EventMedia, ExternalAction, Fact, FactList, Organizer } from './event-detail-parts';

/**
 * Toplanan etkinliğin detay verisi (WEB-092 `ImportedEventView`'dan `toImportedEventDetailView` ile eşlenir; sayfa
 * `/etkinlikler/toplanan/[toplanan]`). Kayıt, katılım, sayı yok: Koro etkinliği değildir.
 */
export type ImportedEventDetailView = {
  title: string;
  startsAt: string;
  endsAt?: string;
  allDay: boolean;
  timeZone: string;
  /** Etkinlik kategorisi (Go değeri; hap). */
  category?: string;
  locationText?: string;
  /** Kopyalanmış afiş (BE-230 `image_url`; public medya adresi, `publicMediaUrl` süzgecinden geçmiş). Yoksa kırpma. */
  posterUrl?: string;
  /** Dış kayıt formu (BE-230 `registration_url`; yalnız http(s)). */
  formUrl?: string;
  /** Bitti (Go `ended`): "Sona erdi", birincil düğme yok; kaynak bağlantısı kalır. */
  ended?: boolean;
  source: EtkinlikKaynagi;
  /** Eşleşmiş kulüp (public sayfa yolu). */
  club?: { name: string; href: string };
};

const LINE =
  'm-0 flex flex-wrap items-center gap-2 text-[15px] leading-[22px] text-muted-foreground';
const TEXT_LINK =
  '-ml-2 inline-flex min-h-11 items-center rounded-full px-2 font-semibold text-foreground underline underline-offset-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * Toplanan etkinliğin detayı (koro-design S1 `toplanan`; 07 §4.2, §6.2; WEB-099 → WEB-109): aynı şablon, farkı
 * yuvalarda.
 * - Görsel: afiş kırpılmadan (4:5), yoksa dikey kırpma kapak.
 * - Kart (her genişlikte): birincil düğme (dış form varsa **"Formu aç ↗"**, yoksa Instagram kaynağında **"Instagram'da
 *   gör ↗"**, web kaynağında **"Paylaşımı gör ↗"**; 1024 px altında eylem çubuğunda) ve kaynak satırı ("Kaynak:
 *   instagram.com · Sayfayı aç ↗"). **"Kayıt ol" hiçbir yerde yazılmaz.**
 * - Gövde: "Bilgi hatalı mı? Bildir" (`report`), "Etkinlikleri nereden topluyoruz? Kaynaklar", eşleşmiş kulüpte "Bu
 *   senin kulübün mü? Etkinliği yönet" (kulüp sayfasına: sahiplenme orada).
 * - Biten etkinlik (S1 `durum=gecmis`): düğme yok, eylem çubuğu yok, kartta "Sona erdi" + kaynak satırı ("Sayfayı aç" bağlantısıyla).
 * - Gömme, Instagram simgesi yok. JSON-LD'yi sayfa `head` yuvasına koyar (`importedEventJsonLd`, WEB-131).
 */
export function ImportedEventDetail({
  event,
  head,
  report,
}: {
  event: ImportedEventDetailView;
  /** Görünmez sayfa başı öğeleri (JSON-LD). */
  head?: ReactNode;
  report?: ReactNode;
}) {
  const t = useTranslations('events.detail');
  const tImported = useTranslations('importedEvents.detail');
  const tSource = useTranslations('koro.source');
  const tEvents = useTranslations('events');
  const tCategories = useTranslations('events.categories');
  const format = useFormatter();
  const formUrl = event.ended ? undefined : safeHttpUrl(event.formUrl);
  const sourceUrl = event.source.url;
  let primary: ReactNode = null;
  if (formUrl) {
    primary = (
      <ExternalAction href={formUrl} newTab={t('newTab')}>
        {tImported('openForm')}
      </ExternalAction>
    );
  } else if (sourceUrl && !event.ended) {
    primary = (
      <ExternalAction href={sourceUrl} newTab={t('newTab')}>
        {event.source.kind === 'instagram' ? tSource('viewOnInstagram') : t('viewPost')}
      </ExternalAction>
    );
  }
  const host = event.source.kind === 'instagram' ? 'instagram.com' : event.source.host;
  const timing = {
    startsAt: event.startsAt,
    ...(event.endsAt ? { endsAt: event.endsAt } : {}),
    timeZone: event.timeZone,
    allDay: event.allDay,
  };

  return (
    <EventDetailLayout
      head={head}
      back={{ href: EVENTS_PATH, label: tEvents('listTitle') }}
      {...(event.category ? { category: labelOr(tCategories, event.category) } : {})}
      date={{ startsAt: event.startsAt, timeZone: event.timeZone }}
      title={event.title}
      organizer={
        event.club ? (
          <Organizer name={event.club.name} href={event.club.href} seed={event.club.href} />
        ) : undefined
      }
      facts={
        <FactList>
          <Fact icon={CalendarIcon} label={t('when')}>
            <time dateTime={event.startsAt} className="tabular-nums">
              {formatEventWhen(format, timing)}
            </time>
          </Fact>
          {event.locationText ? (
            <Fact icon={MapPinIcon} label={t('where')}>
              {event.locationText}
            </Fact>
          ) : null}
        </FactList>
      }
      media={
        <EventMedia
          src={event.posterUrl}
          alt={t('posterAlt', { title: event.title })}
          seed={event.club?.name ?? (event.source.kind === 'web' ? event.source.host : event.title)}
        />
      }
      cardLabel={t('participation')}
      cardAlways
      card={
        <>
          {event.ended ? (
            <p className="m-0 text-sm text-muted-foreground">{tImported('ended')}</p>
          ) : null}
          {primary}
          <KaynakSatiri
            source={event.source}
            timeZone={event.timeZone}
            link={!!formUrl || !sourceUrl || event.ended === true}
          />
        </>
      }
      bar={
        event.ended
          ? undefined
          : {
              when: primary ? tImported('sourceLine', { host }) : formatEventStart(format, timing),
              action: primary ? (
                <>
                  {primary}
                  <p data-slot="cta-note" className="m-0">
                    {tImported('registerAtSource')}
                  </p>
                </>
              ) : undefined,
            }
      }
    >
      <div className="flex flex-col gap-1 border-t pt-6">
        {report ? (
          <p className={LINE}>
            {tImported('reportPrompt')} {report}
          </p>
        ) : null}
        <p className={LINE}>
          {tImported('sourcesPrompt')}{' '}
          <Link href={SOURCES_PATH} className={TEXT_LINK}>
            {tImported('sources')}
          </Link>
        </p>
        {event.club ? (
          <p className={LINE}>
            {tImported('managePrompt')}{' '}
            <Link href={event.club.href} className={TEXT_LINK}>
              {tImported('manage')}
            </Link>
          </p>
        ) : null}
      </div>
    </EventDetailLayout>
  );
}
