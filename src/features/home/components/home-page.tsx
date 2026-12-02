import { getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { type ReactNode, Suspense } from 'react';

import { DateChips } from '@/components/koro/date-chips';
import { DATE_PARAM } from '@/components/koro/dates';
import { KirpmaKapak } from '@/components/koro/kirpma-kapak';
import { KulupKarti, UniversiteKutusu } from '@/components/koro/kulup-karti';
import { loadClubList } from '@/features/clubs/data';
import { EventGrid } from '@/features/events/components/event-agenda';
import { JsonLd } from '@/features/public/components/json-ld';
import { labelOr } from '@/features/public/labels';
import { CATEGORY_PARAM } from '@/features/public/list-filters';
import {
  CLUBS_PATH,
  clubPath,
  EVENTS_PATH,
  UNIVERSITIES_PATH,
  universityPath,
} from '@/features/public/paths';
import { loadUniversityList } from '@/features/universities/data';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { COMPANY_CREATE_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { HOME_CATEGORIES, HOME_LIST_SIZE, HOME_WEEK_SIZE } from '../blocks';
import { loadWeekEvents } from '../data';
import { HomeSearch } from './home-search';
import { HomeStats } from './home-stats';

/**
 * Ana sayfa (07 §7.1 sıra 2, AS §4.1; WEB-098): "Kampüste bu hafta ne var?". Önce içerik (07 ilke 1): hero (başlık, Go
 * özet sayıları gelince tek satır, arama + üniversite seçici; düğme yok), tarih çipleri, "Bu hafta" şeridi (Koro +
 * toplanan etkinlikler), kategoriler, üniversiteler, kulüpler, iki bağlantılı bant. Tanıtım (ilke maddeleri, kitle
 * kartları, Ürünlerimiz) altbilgiye indi. Bölüm verisi okunamazsa bölüm düşer, sayfa açık kalır. Kişisel veri ve oturum
 * okunmaz.
 */
export async function HomePage({
  jsonLd,
  locale,
  now,
}: {
  jsonLd: object;
  locale: Locale;
  /** İstek anı ("Bu hafta" aralığı ve "Bugün" rozeti). */
  now: number;
}) {
  const t = await getTranslations('home');
  return (
    <main id="main">
      <section
        aria-labelledby="home-title"
        className="mb-8 flex flex-col gap-4 pt-4 sm:mb-12 sm:pt-10"
      >
        <h1 id="home-title" className="mb-0">
          {t('title')}
        </h1>
        <HomeStats />
        <HomeSearch locale={locale} />
        <DateChips path={EVENTS_PATH} />
      </section>

      <Suspense fallback={null}>
        <ThisWeek now={now} />
      </Suspense>
      <Categories />
      <Suspense fallback={null}>
        <Universities />
      </Suspense>
      <Suspense fallback={null}>
        <Clubs />
      </Suspense>

      <nav
        aria-label={t('band.label')}
        className="mb-4 flex flex-col gap-3 rounded-koro-kart bg-muted p-6 sm:flex-row sm:justify-center sm:gap-8"
      >
        <BandLink href={CLUBS_PATH}>{t('band.clubs')}</BandLink>
        <BandLink href={COMPANY_CREATE_PATH}>{t('band.companies')}</BandLink>
      </nav>
      <JsonLd data={jsonLd} />
    </main>
  );
}

function BandLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-lg font-semibold text-primary underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}

/**
 * Bölüm verisi: Go'ya ulaşılamazsa bölüm düşer, sayfa açık kalır (liste sayfaları hata sınırına düşer). Hata "use
 * cache"e girmez (yükleyici fırlatır, burada yakalanır); Next'in iç sinyalleri yeniden fırlar.
 */
async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
}

function HomeSection({
  id,
  title,
  more,
  children,
}: {
  id: string;
  title: string;
  more?: { href: string | { pathname: string; query: Record<string, string> }; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mb-10 sm:mb-14">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="my-0">
          {title}
        </h2>
        {more ? (
          <Link
            href={more.href}
            className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline"
          >
            {more.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** "Bu hafta" şeridi: bu haftanın (bugün → Pazar) Koro ve toplanan etkinlikleri, en yakın önce. Etkinlik yoksa bölüm yok. */
async function ThisWeek({ now }: { now: number }) {
  const events = await optional(() => loadWeekEvents(now, HOME_WEEK_SIZE));
  if (!events || events.length === 0) return null;
  const t = await getTranslations('home.week');
  return (
    <HomeSection
      id="home-week"
      title={t('title')}
      more={{
        href: { pathname: EVENTS_PATH, query: { [DATE_PARAM]: 'bu-hafta' } },
        label: t('all'),
      }}
    >
      <EventGrid
        events={events}
        layout="vertical"
        now={now}
        className="flex snap-x gap-4 overflow-x-auto pb-2 sm:grid sm:overflow-visible [&>li]:w-64 [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-auto"
      />
    </HomeSection>
  );
}

/** Kategoriler: kırpma kapaklı kutular → kategoriye süzülmüş liste. Sayı yok (Go'da kategori sayımı yok; uydurulmaz). */
async function Categories() {
  const [t, labels] = await Promise.all([
    getTranslations('home.categories'),
    getTranslations('events.categories'),
  ]);
  return (
    <HomeSection id="home-categories" title={t('title')}>
      <ul className="mb-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
        {HOME_CATEGORIES.map((category) => (
          <li key={category} className="min-w-0">
            <Link
              href={{ pathname: EVENTS_PATH, query: { [CATEGORY_PARAM]: category } }}
              className={cn(
                'relative block aspect-[413/190] overflow-hidden rounded-koro-kart border text-foreground no-underline',
                'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
              )}
            >
              <KirpmaKapak fill decorative seed={category} ratio="genis" />
              <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-koro-gece px-3 py-1.5 text-sm font-semibold text-koro-gece-ustu">
                {labels(category)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

async function Universities() {
  const page = await optional(() => loadUniversityList(undefined, undefined, HOME_LIST_SIZE));
  if (!page || page.items.length === 0) return null;
  const t = await getTranslations('home.universities');
  return (
    <HomeSection
      id="home-universities"
      title={t('title')}
      more={{ href: UNIVERSITIES_PATH, label: t('all') }}
    >
      <ul className="mb-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {page.items.map((u) => (
          <li key={u.universityId} className="flex min-w-0">
            <UniversiteKutusu
              className="w-full"
              university={{
                id: u.universityId,
                href: universityPath(u.universityId),
                name: u.name,
                ...(u.shortName ? { shortName: u.shortName } : {}),
              }}
            />
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

async function Clubs() {
  const page = await optional(() => loadClubList(undefined, HOME_LIST_SIZE));
  if (!page || page.items.length === 0) return null;
  const [t, categories] = await Promise.all([
    getTranslations('home.clubs'),
    getTranslations('clubs.categories'),
  ]);
  return (
    <HomeSection id="home-clubs" title={t('title')} more={{ href: CLUBS_PATH, label: t('all') }}>
      <ul className="mb-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {page.items.map((club) => (
          <li key={club.orgId} className="flex min-w-0">
            <KulupKarti
              className="w-full"
              club={{
                id: club.orgId,
                href: clubPath(club.slug),
                name: club.name,
                category: labelOr(categories, club.category),
                ...(club.logoUrl ? { logoUrl: club.logoUrl } : {}),
              }}
            />
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
