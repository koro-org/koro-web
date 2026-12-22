import { ChevronRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { DATE_PARAM, dayKey } from '@/components/koro/dates';
import {
  HaftaBaglantilari,
  HaftaCipleri,
  type SuzulenGun,
  bosCipler,
} from '@/components/koro/hafta-cipleri';
import { KoroIsaretKontur } from '@/components/koro/koro-isaret';
import { LateSection } from '@/components/shell/late-section';
import { buttonVariants } from '@/components/ui/button';
import { FOR_CLUBS_PATH, FOR_COMPANIES_PATH } from '@/features/audiences/paths';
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
import {
  CLUBS_PATH,
  EVENTS_PATH,
  UNIVERSITIES_PATH,
  universityPath,
} from '@/features/public/paths';
import { loadUniversityDirectory, loadUniversityList } from '@/features/universities/data';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { FEED_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { HOME_CLUB_SIZE, HOME_UNIVERSITY_SIZE, HOME_WEEK_SIZE } from '../blocks';
import { loadCampusPosts } from '../campus-posts';
import { loadHomeSummary, loadWeekEvents } from '../data';
import { loadHomeRecommendations } from '../for-you';
import { DuyuruKarti } from './duyuru-karti';
import { HomeSearch } from './home-search';

/** Açık mavi bölüm bandı (S1 `koro-ton-bant`): zemin kenardan kenara (gölge + kırpma; yatay taşma yok). */
const BAND = 'bg-secondary shadow-[0_0_0_100vmax_var(--secondary)] [clip-path:inset(0_-100vmax)]';
// `mb-0`: taban `main section` alt boşluğu (16 px) bölüm aralarını büyütmesin.
const SECTION = 'mb-0 py-12 lg:py-16';
const SECTION_TITLE =
  'm-0 text-2xl leading-[30px] font-bold tracking-[-0.02em] lg:text-[32px] lg:leading-[38px] lg:tracking-[-0.025em]';
const MORE_LINK =
  'inline-flex min-h-11 items-center rounded-full font-semibold text-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';
/** Dar ekranda yatay şerit (S1 `koro-kulup-seridi`, v1.2 `koro-duyuru-liste`): kenardan kenara kayar. */
const STRIP =
  'max-sm:-mx-(--kenar) max-sm:grid-flow-col max-sm:grid-cols-none max-sm:snap-x max-sm:snap-mandatory max-sm:gap-3 max-sm:overflow-x-auto max-sm:scroll-px-(--kenar) max-sm:px-(--kenar) max-sm:pt-1 max-sm:pb-2 max-sm:[scrollbar-width:none]';

/**
 * Ana sayfa (koro-design S1 `ana-sayfa`, v1.2 H1 düzeni; WEB-098 → WEB-109 → WEB-171): tek sütunlu vitrin (büyük
 * başlık, alt cümle, arama hapı, altında public sayaç) → "Bu hafta" (yerinde süzen tarih çipleri, gün gün kartlar) →
 * oturumluda "Senin için" (öneri) ve "Kampüsten duyurular" (akış) → kulüpler → üniversiteler (tek satır ad + şehir
 * şeridi) → kulüpler ve şirketler için iki yönlendirme (işaret konturlu). Bölüm başlıkları listeye bağlanır; "Tümünü
 * gör" yalnız "Bu hafta"da. Her bölüm kendi `<Suspense>` deliğinde; "Bu hafta" iskelet, boş ve hata hâllerini çizer,
 * öteki bölümler verisi yoksa düşer. Kişisel veri yalnız oturumlu deliklerde (cookie varken, önbelleksiz).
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
        <LateSection
          order={1}
          // Çiplerin süzdüğü kap; belgenin sonuna düşerse de boş durumlar gizli kalır.
          className="koro-hafta-suzgec"
          fallback={
            <div data-gec-yedek="">
              <SectionLoading label={tEvents('loading')} />
            </div>
          }
        >
          <ThisWeek now={now} />
        </LateSection>
      </section>

      <LateSection order={2} fallback={null}>
        <ForYou />
      </LateSection>
      <LateSection order={3} fallback={null}>
        <CampusPosts />
      </LateSection>
      <LateSection order={4} fallback={null}>
        <Clubs />
      </LateSection>
      <LateSection order={5} fallback={null}>
        <Universities />
      </LateSection>

      <section aria-label={t('band.label')} data-gec-ardi="" className={SECTION}>
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 md:gap-5">
          <li className="flex">
            <Yonlendirme
              href={FOR_CLUBS_PATH}
              title={t('band.clubs')}
              body={t('band.clubsBody')}
              tone="mor"
            />
          </li>
          <li className="flex">
            <Yonlendirme
              href={FOR_COMPANIES_PATH}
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
 * Vitrin (koro-design v1.2 `koro-vitrin`): tek sütun, ortada büyük başlık, alt cümle, arama hapı ve altında public
 * sayaç; süs kırpma yok. Alt çizgi kenardan kenara (gölge + kırpma; yatay taşma yok). `data-koro-vitrin`
 * (WEB-107 `VITRIN_ATTRIBUTE`): arama burada olduğundan üst çubuk geniş ekranda kendi kutusunu gizler.
 */
async function Vitrin({ locale }: { locale: Locale }) {
  const t = await getTranslations('home');
  return (
    <section
      data-koro-vitrin=""
      aria-labelledby="home-title"
      className={cn(
        'relative mb-0 flex flex-col items-center gap-4 pt-8 pb-8 text-center sm:gap-5 sm:pt-10 sm:pb-10 lg:pt-16 lg:pb-14',
        "after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border after:shadow-[0_0_0_100vmax_var(--border)] after:[clip-path:inset(0_-100vmax)] after:content-['']",
      )}
    >
      <h1
        id="home-title"
        className="m-0 max-w-[14em] text-[36px] leading-10 font-bold tracking-[-0.03em] text-balance sm:text-[56px] sm:leading-[58px] sm:tracking-[-0.035em] lg:text-[68px] lg:leading-[1.02] lg:tracking-[-0.04em]"
      >
        {t('title')}
      </h1>
      <p className="m-0 max-w-[34em] text-base leading-6 text-muted-foreground sm:text-[17px] sm:leading-[26px] lg:text-lg lg:leading-7">
        {t('lead')}
      </p>
      <div className="mt-2 w-full max-w-160 text-left lg:mt-3">
        <HomeSearch locale={locale} />
      </div>
      {/* Sayacın satırı baştan ayrılır: sonradan gelince altındaki bölüm 42 px kaymasın (WEB-213). */}
      <Suspense fallback={<div aria-hidden="true" className="mt-1 h-[22px]" />}>
        <Sayac />
      </Suspense>
    </section>
  );
}

/** Vitrin sayacı: "N etkinlik · N kulüp · N üniversite" (`getPublicSummary`); okunamazsa çizilmez. */
async function Sayac() {
  const result = await settleSection(loadHomeSummary);
  const summary = result.ok ? result.value : null;
  if (!summary) return null;
  const t = await getTranslations('home.summary');
  const strong = (chunks: ReactNode) => (
    <strong className="font-bold text-foreground">{chunks}</strong>
  );
  const parts = [
    t.rich('events', { count: summary.events, strong }),
    t.rich('clubs', { count: summary.clubs, strong }),
    t.rich('universities', { count: summary.universities, strong }),
  ];
  return (
    <p
      data-slot="vitrin-sayac"
      className="m-0 mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[15px] leading-[22px] text-muted-foreground tabular-nums"
    >
      {parts.map((part, i) => (
        <span key={i} className="contents">
          {i > 0 ? (
            <span aria-hidden="true" className="text-input">
              ·
            </span>
          ) : null}
          <span>{part}</span>
        </span>
      ))}
    </p>
  );
}

/** Süzülen çipin boş durum metni: seçili aralığı söyler ("Bugün etkinlik yok."), "Bu hafta" yalnız Tümü'nde. */
const BOS_METIN = {
  bugun: 'emptyToday',
  yarin: 'emptyTomorrow',
  'hafta-sonu': 'emptyWeekend',
} as const satisfies Record<SuzulenGun, string>;

/**
 * "Bu hafta": gün gün kartlar; günü olmayan her çip için kendi aralığını söyleyen boş durum (`data-bos`). Hafta
 * tümden boşsa Tümü'nde "Bu hafta etkinlik yok." ve "Etkinlikleri keşfet" (`data-bos="bu-hafta"`).
 */
async function ThisWeek({ now }: { now: number }) {
  const [t, tEvents] = await Promise.all([getTranslations('home.week'), getTranslations('events')]);
  const result = await settleSection(() => loadWeekEvents(now, HOME_WEEK_SIZE));
  if (!result.ok || result.value === null) return <SectionError body={t('error')} />;
  const events = result.value;
  const today = dayKey(now, AGENDA_TIME_ZONE);
  const days = groupByDay(events, now);
  const empty = bosCipler(
    days.map(({ day }) => day),
    today,
    AGENDA_TIME_ZONE,
  );
  return (
    <>
      {events.length === 0 ? (
        <div data-bos="bu-hafta">
          <BosDurum
            kind="start"
            title={t('empty')}
            action={
              <Link href={EVENTS_PATH} className={buttonVariants({ size: 'sm' })}>
                {tEvents('explore')}
              </Link>
            }
          />
        </div>
      ) : (
        <EventDays days={days} today={today} headingLevel={3} />
      )}
      {empty.map((preset) => (
        <div key={preset} data-bos={preset}>
          <BosDurum kind="no-results" title={t(BOS_METIN[preset])} />
        </div>
      ))}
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

/**
 * "Kampüsten duyurular" (koro-design v1.2, yalnız oturumluda; `getFeed` `tab=discover`): kulüp ve şirketlerin son dört
 * gönderisi kompakt kartla, bantta; başlık Duyurular'a bağlanır. Anonimde ya da akış boşsa bölüm yok.
 */
async function CampusPosts() {
  const posts = await loadCampusPosts();
  if (!posts) return null;
  const t = await getTranslations('home.posts');
  return (
    <HomeSection id="kampus-duyurulari" title={t('title')} href={FEED_PATH} band>
      <ul
        className={cn(
          'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4',
          STRIP,
          'max-sm:auto-cols-[84%]',
        )}
      >
        {posts.map((post) => (
          <li key={post.post_id} className="flex min-w-0 snap-start [&>article]:w-full">
            <DuyuruKarti post={post} />
          </li>
        ))}
      </ul>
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
    <HomeSection id="kulupler" title={t('title')} href={CLUBS_PATH}>
      <ul
        className={cn(
          'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4',
          STRIP,
          'max-sm:auto-cols-[80%]',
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

/**
 * Üniversiteler (koro-design v1.2 `koro-uni-bant`): bantta tek satır "kısa ad + şehir" şeridi, her öğe üniversite
 * sayfasına; başlık listeye bağlanır. Geniş ekranda başlık ve şerit aynı satırda; dar ekranda şerit alta sarar.
 */
async function Universities() {
  const result = await settleSection(() =>
    loadUniversityList(undefined, undefined, HOME_UNIVERSITY_SIZE),
  );
  const page = result.ok ? result.value : null;
  if (!page || page.items.length === 0) return null;
  const t = await getTranslations('home.universities');
  const titleId = 'universiteler-baslik';
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'mb-0 flex flex-col gap-4 py-8 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:py-10',
        BAND,
      )}
    >
      <h2 id={titleId} className={cn(SECTION_TITLE, 'shrink-0')}>
        <TitleLink href={UNIVERSITIES_PATH}>{t('title')}</TitleLink>
      </h2>
      <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-2 p-0">
        {page.items.map((university) => (
          <li key={university.universityId} className="flex">
            <Link
              href={universityPath(university.universityId)}
              className="inline-flex min-h-11 items-baseline gap-2 rounded-full border-[1.5px] border-border bg-card px-4 py-2.5 text-foreground no-underline hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="text-[15px] leading-5 font-bold tracking-[-0.01em]">
                {university.shortName ?? university.name}
              </span>
              <span className="shrink-0 text-[13px] leading-[18px] text-muted-foreground">
                {university.city}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Bölüm başlığı bağlantısı (koro-design v1.2 `koro-bolum__baslik-baglanti`): ad + sağ ok; üstüne gelince ok kayar. */
function TitleLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group/baslik inline-flex min-h-11 items-center gap-2 rounded-md text-inherit no-underline decoration-2 underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {children}
      <ChevronRightIcon
        aria-hidden="true"
        className="size-5 shrink-0 text-muted-foreground transition-[translate,color] duration-150 ease-koro group-hover/baslik:translate-x-[3px] group-hover/baslik:text-primary motion-reduce:transition-none motion-reduce:group-hover/baslik:translate-x-0"
      />
    </Link>
  );
}

function HomeSection({
  id,
  title,
  href,
  more,
  band = false,
  className,
  children,
}: {
  id: string;
  className?: string;
  title: string;
  /** Başlık bu listeye bağlanır (v1.2: "Tümünü gör" yerine). */
  href?: string;
  more?: { href: string; label: string };
  band?: boolean;
  children: ReactNode;
}) {
  const titleId = `${id}-baslik`;
  return (
    <section aria-labelledby={titleId} className={cn(SECTION, band && BAND, className)}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h2 id={titleId} className={SECTION_TITLE}>
          {href ? <TitleLink href={href}>{title}</TitleLink> : title}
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

/**
 * Kulüpler ve şirketler için büyük yönlendirme (S1 `koro-yonlendirme__oge`, v1.2): kartın tamamı bağlantı, sağ üstte
 * Koro işaretinin bir figürünün konturu (mor kartta sol, gece kartta sağ figür; süs), sağ altta ok.
 */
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
        'group relative grid min-h-42 w-full grid-cols-[minmax(0,1fr)_auto] gap-4 overflow-hidden rounded-koro-pano p-6 no-underline lg:min-h-50 lg:p-8',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        tone === 'mor'
          ? 'bg-koro-mor text-koro-mor-ustu'
          : // Gecede yükseltilmiş zemin + çizgi; belirteç sistem koyu tercihinde de döner.
            'bg-(--gece-kutu) text-koro-gece-ustu ring-[1.5px] ring-(--gece-kutu-cizgi) ring-inset',
      )}
    >
      <KoroIsaretKontur
        side={tone === 'mor' ? 'sol' : 'sag'}
        className={cn(
          'pointer-events-none absolute -top-3.5 -right-6 w-[210px] lg:-top-14 lg:-right-2 lg:w-[330px]',
          tone === 'mor' ? 'stroke-koro-mor-ustu/26' : 'stroke-koro-gece-ustu/16',
        )}
      />
      <span className="relative z-1 flex max-w-[12.5em] flex-col gap-2 self-start lg:max-w-84">
        <span className="text-[26px] leading-[30px] font-bold tracking-[-0.02em] decoration-2 underline-offset-4 group-hover:underline lg:text-[32px] lg:leading-[38px] lg:tracking-[-0.025em]">
          {title}
        </span>
        <span className="text-base leading-6">{body}</span>
      </span>
      <span
        aria-hidden="true"
        className="relative z-1 inline-flex size-13 shrink-0 items-center justify-center self-end rounded-full bg-koro-beyaz text-koro-gece transition-transform duration-150 ease-koro group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
      >
        <ChevronRightIcon className="size-5" />
      </span>
    </Link>
  );
}
