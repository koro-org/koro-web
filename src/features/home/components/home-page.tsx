import { ChevronRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { DATE_PARAM, dayKey } from '@/components/koro/dates';
import { HaftaBaglantilari, HaftaCipleri, bosCipler } from '@/components/koro/hafta-cipleri';
import { KoroIsaret } from '@/components/koro/koro-isaret';
import { buttonVariants } from '@/components/ui/button';
import { loadClubList } from '@/features/clubs/data';
import { ClubListCard } from '@/features/clubs/components/club-list-card';
import { AGENDA_TIME_ZONE, groupByDay } from '@/features/events/agenda';
import { EventDays, EventGrid } from '@/features/events/components/event-agenda';
import { JsonLd } from '@/features/public/components/json-ld';
import {
  SectionError,
  SectionLoading,
  settleSection,
} from '@/features/public/components/section-states';
import { koroEventKart } from '@/features/public/event-cards';
import { labelOr } from '@/features/public/labels';
import { FROM_PARAM, TO_PARAM } from '@/features/public/list-filters';
import { CLUBS_PATH, EVENTS_PATH, UNIVERSITIES_PATH } from '@/features/public/paths';
import { loadUniversityDirectory, loadUniversityList } from '@/features/universities/data';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { COMPANY_CREATE_PATH, FEED_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import {
  HOME_CLUB_SIZE,
  HOME_NEXT_WEEK_SIZE,
  HOME_UNIVERSITY_SIZE,
  HOME_WEEK_SIZE,
} from '../blocks';
import {
  loadNextUniversityEvent,
  loadNextWeekEvents,
  loadWeekEvents,
  nextWeekRange,
} from '../data';
import { loadHomeRecommendations } from '../for-you';
import { EtkinlikSeridi } from './etkinlik-seridi';
import { HomeSearch } from './home-search';
import { UniversiteSiradaKarti } from './universite-sirada-karti';

/** Açık mavi bölüm bandı (S1 `koro-ton-bant`): zemin kenardan kenara (gölge + kırpma; yatay taşma yok). */
const BAND = 'bg-secondary shadow-[0_0_0_100vmax_var(--secondary)] [clip-path:inset(0_-100vmax)]';
// `mb-0`: taban `main section` alt boşluğu (16 px) bölüm aralarını büyütmesin.
const SECTION = 'mb-0 py-12 lg:py-16';
const SECTION_TITLE =
  'm-0 text-2xl leading-[30px] font-bold tracking-[-0.02em] lg:text-[32px] lg:leading-[38px] lg:tracking-[-0.025em]';
const MORE_LINK =
  'inline-flex min-h-11 items-center rounded-full font-semibold text-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * Ana sayfa (koro-design S1 `ana-sayfa`; AS §4.1, WEB-098 → WEB-109): vitrin (büyük başlık, alt cümle, arama hapı,
 * sağda kırpma; düğme yok) → "Bu hafta" (yerinde süzen tarih çipleri, gün gün kartlar) → oturumluda "Senin için"
 * (öneri) → "Önümüzdeki hafta" bandı (satırlar) → kulüpler → üniversiteler bandı ("Sıradaki") → kulüpler ve şirketler
 * için iki yönlendirme. Her bölüm kendi `<Suspense>` deliğinde; "Bu hafta" iskelet, boş ve hata hâllerini çizer, öteki
 * bölümler verisi yoksa düşer. Kişisel veri yalnız "Senin için" deliğinde (cookie varken, önbelleksiz).
 */
export async function HomePage({
  jsonLd,
  locale,
  now,
}: {
  jsonLd: object;
  locale: Locale;
  /** İstek anı ("Bu hafta" aralığı, "Bugün"). */
  now: number;
}) {
  const [t, tEvents] = await Promise.all([getTranslations('home'), getTranslations('events')]);
  return (
    // Son bölüm beyaz, altbilgi doğrudan bağlanır (S1 `koro-s1--ana`): `-mb-16` altbilginin 64 px üst boşluğunu kapatır.
    <main id="main" className="-mt-6 -mb-16 sm:-mt-8">
      <Vitrin locale={locale} />

      <section
        id="bu-hafta"
        aria-labelledby="bu-hafta-baslik"
        className="koro-hafta-suzgec mb-0 scroll-mt-(--ust-cubuk-yukseklik) pt-8 pb-12 lg:pt-14 lg:pb-16"
      >
        <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 md:grid-cols-[auto_minmax(0,1fr)_auto]">
          <h2 id="bu-hafta-baslik" className={cn(SECTION_TITLE, 'col-start-1 row-start-1')}>
            {t('week.title')}
          </h2>
          <HaftaCipleri className="col-span-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1" />
          <HaftaBaglantilari
            href={{ pathname: EVENTS_PATH, query: { [DATE_PARAM]: 'bu-hafta' } }}
            label={t('week.all')}
            className={cn(MORE_LINK, 'col-start-2 row-start-1 justify-self-end md:col-start-3')}
          />
        </div>
        <Suspense fallback={<SectionLoading label={tEvents('loading')} />}>
          <ThisWeek now={now} />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <ForYou />
      </Suspense>
      <Suspense fallback={null}>
        <NextWeek now={now} />
      </Suspense>
      <Suspense fallback={null}>
        <Clubs />
      </Suspense>
      <Suspense fallback={null}>
        <Universities now={now} />
      </Suspense>

      <section aria-label={t('band.label')} className={SECTION}>
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 md:gap-5">
          <li className="flex">
            <Yonlendirme
              href={CLUBS_PATH}
              title={t('band.clubs')}
              body={t('band.clubsBody')}
              tone="mor"
            />
          </li>
          <li className="flex">
            <Yonlendirme
              href={COMPANY_CREATE_PATH}
              title={t('band.companies')}
              body={t('band.companiesBody')}
              tone="gece"
            />
          </li>
        </ul>
      </section>
      <JsonLd data={jsonLd} />
    </main>
  );
}

/**
 * Vitrin (S1 `koro-vitrin`): solda büyük başlık, alt cümle ve arama hapı; sağda sayfa kenarına taşan kırpma (işaretin
 * derin mavi kadrajı, süs). `data-koro-vitrin` (WEB-107 `VITRIN_ATTRIBUTE`): arama burada olduğundan üst çubuk geniş
 * ekranda kendi kutusunu gizler.
 */
async function Vitrin({ locale }: { locale: Locale }) {
  const t = await getTranslations('home');
  return (
    <section
      data-koro-vitrin=""
      aria-labelledby="home-title"
      className={cn(
        'mb-0 grid grid-cols-[minmax(0,1fr)_16px_calc(var(--s1-serit)-var(--kenar))] gap-y-4 pt-6 pb-2',
        'sm:grid-cols-[minmax(0,1fr)_24px_minmax(0,34%)] sm:gap-y-5 sm:pt-8 sm:pb-4',
        'lg:grid-cols-[minmax(0,54fr)_64px_minmax(0,46fr)] lg:grid-rows-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)] lg:gap-y-0 lg:pt-10 lg:pb-6',
      )}
    >
      <h1
        id="home-title"
        className="col-start-1 row-start-1 m-0 self-center text-[32px] leading-[38px] font-bold tracking-[-0.03em] text-balance sm:self-end sm:text-[56px] sm:leading-[58px] sm:tracking-[-0.035em] lg:row-start-2 lg:text-[72px] lg:leading-[0.98] lg:tracking-[-0.04em]"
      >
        {t('title')}
      </h1>
      <p className="col-span-3 row-start-2 m-0 max-w-[34em] text-base leading-6 text-muted-foreground sm:col-span-1 sm:self-start sm:text-[17px] sm:leading-[26px] lg:row-start-3 lg:mt-5 lg:text-lg lg:leading-7">
        {t('lead')}
      </p>
      <div className="col-span-3 row-start-3 mt-1 lg:col-span-1 lg:row-start-4 lg:mt-8">
        <HomeSearch locale={locale} />
      </div>
      <div
        aria-hidden="true"
        className={cn(
          'relative col-start-3 row-start-1 -mr-(--kenar) min-h-30 overflow-hidden rounded-l-koro-kart bg-koro-derin-mavi',
          'sm:row-span-2 sm:min-h-70 sm:rounded-l-koro-pano lg:row-span-5 lg:row-start-1 lg:min-h-(--s1-vitrin-yukseklik)',
        )}
      >
        <KoroIsaret
          tone="derin-mavi-ustu"
          className="absolute top-[13%] left-0 h-[205.4%] w-auto max-w-none -translate-x-[45%] sm:-translate-x-[37%] lg:-translate-x-[35%]"
        />
      </div>
    </section>
  );
}

/** "Bu hafta": gün gün kartlar; her tarih çipi için gün yoksa o çipin boş durumu (`data-bos`). */
async function ThisWeek({ now }: { now: number }) {
  const [t, tEvents] = await Promise.all([getTranslations('home.week'), getTranslations('events')]);
  const result = await settleSection(() => loadWeekEvents(now, HOME_WEEK_SIZE));
  if (!result.ok || result.value === null) return <SectionError body={t('error')} />;
  const events = result.value;
  if (events.length === 0) {
    return (
      <BosDurum
        kind="start"
        title={t('empty')}
        description={t('emptyBody')}
        action={
          <Link href={EVENTS_PATH} className={buttonVariants({ size: 'sm' })}>
            {tEvents('explore')}
          </Link>
        }
      />
    );
  }
  const today = dayKey(now, AGENDA_TIME_ZONE);
  const days = groupByDay(events, now);
  const empty = bosCipler(
    days.map(({ day }) => day),
    today,
    AGENDA_TIME_ZONE,
  );
  return (
    <>
      <EventDays days={days} today={today} headingLevel={3} />
      {empty.length > 0 ? (
        <div data-bos={empty.join(' ')}>
          <BosDurum kind="no-results" title={tEvents('agenda.noResults')} />
        </div>
      ) : null}
    </>
  );
}

/** "Senin için" (öneri, yalnız oturumluda): önerilen etkinlikler ve gerekçe rozeti; veri yoksa bölüm yok. */
async function ForYou() {
  const items = await loadHomeRecommendations();
  if (!items) return null;
  const [t, tReasons] = await Promise.all([
    getTranslations('home.forYou'),
    getTranslations('recommendations.reasons'),
  ]);
  return (
    <HomeSection
      id="senin-icin"
      title={t('title')}
      more={{ href: FEED_PATH, label: t('more') }}
      // "Bu hafta"nın hemen altında: üst boşluk yok (S1 `.koro-bolum + .koro-bolum`).
      className="pt-0 lg:pt-0"
    >
      <EventGrid
        events={items.map((item) => koroEventKart(item.event))}
        reasons={items.map((item) => tReasons(item.reason))}
      />
    </HomeSection>
  );
}

/** "Önümüzdeki hafta" bandı: satırlar; Koro etkinliğinde "Koro'da kayıt", toplananda kaynak. */
async function NextWeek({ now }: { now: number }) {
  const result = await settleSection(() => loadNextWeekEvents(now, HOME_NEXT_WEEK_SIZE));
  if (!result.ok || !result.value || result.value.length === 0) return null;
  const t = await getTranslations('home.nextWeek');
  const { from, to } = nextWeekRange(now);
  const href = { pathname: EVENTS_PATH, query: { [FROM_PARAM]: from, [TO_PARAM]: to } };
  return (
    <HomeSection id="haftaya" title={t('title')} more={{ href, label: t('all') }} band>
      <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-2 lg:gap-x-5">
        {result.value.map((event) => (
          <li key={`${event.kind}:${event.id}`} className="flex min-w-0">
            <EtkinlikSeridi event={event} />
          </li>
        ))}
      </ol>
    </HomeSection>
  );
}

async function Clubs() {
  const [result, universities] = await Promise.all([
    settleSection(() => loadClubList(undefined, HOME_CLUB_SIZE)),
    // Kartın üniversite kısa adı dizinden; dizin okunamazsa satırda yalnız kategori.
    settleSection(loadUniversityDirectory),
  ]);
  const page = result.ok ? result.value : null;
  if (!page || page.items.length === 0) return null;
  const [t, categories] = await Promise.all([
    getTranslations('home.clubs'),
    getTranslations('clubs.categories'),
  ]);
  const universityLabel = new Map(
    (universities.ok ? universities.value : []).map((u) => [u.universityId, u.shortName ?? u.name]),
  );
  return (
    <HomeSection id="kulupler" title={t('title')} more={{ href: CLUBS_PATH, label: t('all') }}>
      <ul
        className={cn(
          'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4',
          // Dar ekranda yatay şerit (S1 `koro-kulup-seridi`): kart %80, kenardan kenara kayar.
          'max-sm:-mx-(--kenar) max-sm:auto-cols-[80%] max-sm:grid-flow-col max-sm:grid-cols-none max-sm:snap-x max-sm:snap-mandatory max-sm:gap-3 max-sm:overflow-x-auto max-sm:scroll-px-(--kenar) max-sm:px-(--kenar) max-sm:pt-1 max-sm:pb-2 max-sm:[scrollbar-width:none]',
        )}
      >
        {page.items.map((club) => (
          <li key={club.orgId} className="flex min-w-0 snap-start [&>article]:w-full">
            <ClubListCard
              club={club}
              category={labelOr(categories, club.category)}
              university={universityLabel.get(club.universityId)}
              headingLevel={3}
            />
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

async function Universities({ now }: { now: number }) {
  const result = await settleSection(() =>
    loadUniversityList(undefined, undefined, HOME_UNIVERSITY_SIZE),
  );
  const page = result.ok ? result.value : null;
  if (!page || page.items.length === 0) return null;
  const [t, next] = await Promise.all([
    getTranslations('home.universities'),
    Promise.all(page.items.map((u) => loadNextUniversityEvent(u.universityId, now))),
  ]);
  return (
    <HomeSection
      id="universiteler"
      title={t('title')}
      more={{ href: UNIVERSITIES_PATH, label: t('all') }}
      band
    >
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-5">
        {page.items.map((university, i) => (
          <li key={university.universityId} className="flex min-w-0">
            <UniversiteSiradaKarti university={university} next={next[i]} now={now} />
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

function HomeSection({
  id,
  title,
  more,
  band = false,
  className,
  children,
}: {
  id: string;
  className?: string;
  title: string;
  more?: { href: string | { pathname: string; query: Record<string, string> }; label: string };
  band?: boolean;
  children: ReactNode;
}) {
  const titleId = `${id}-baslik`;
  return (
    <section aria-labelledby={titleId} className={cn(SECTION, band && BAND, className)}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h2 id={titleId} className={SECTION_TITLE}>
          {title}
        </h2>
        {more ? (
          <Link href={more.href} className={MORE_LINK}>
            {more.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Kulüpler ve şirketler için büyük yönlendirme (S1 `koro-yonlendirme__oge`): kartın tamamı bağlantı, sağ altta ok. */
function Yonlendirme({
  href,
  title,
  body,
  tone,
}: {
  href: string;
  title: string;
  body: string;
  tone: 'mor' | 'gece';
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group grid min-h-42 w-full grid-cols-[minmax(0,1fr)_auto] gap-4 rounded-koro-pano p-6 no-underline lg:min-h-50 lg:p-8',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        tone === 'mor'
          ? 'bg-koro-mor text-koro-mor-ustu'
          : // Gecede yükseltilmiş zemin + çizgi; belirteç sistem koyu tercihinde de döner.
            'bg-(--gece-kutu) text-koro-gece-ustu ring-[1.5px] ring-(--gece-kutu-cizgi) ring-inset',
      )}
    >
      <span className="flex max-w-[26em] flex-col gap-2 self-start">
        <span className="text-[26px] leading-[30px] font-bold tracking-[-0.02em] decoration-2 underline-offset-4 group-hover:underline lg:text-[32px] lg:leading-[38px] lg:tracking-[-0.025em]">
          {title}
        </span>
        <span className="text-base leading-6">{body}</span>
      </span>
      <span
        aria-hidden="true"
        className="inline-flex size-13 shrink-0 items-center justify-center self-end rounded-full bg-koro-beyaz text-koro-gece transition-transform duration-150 ease-koro group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
      >
        <ChevronRightIcon className="size-5" />
      </span>
    </Link>
  );
}
