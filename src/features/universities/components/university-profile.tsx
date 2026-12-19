import { getTranslations } from 'next-intl/server';

import { MapPinIcon } from 'lucide-react';
import { Suspense } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { dayKey } from '@/components/koro/dates';
import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { bosCipler, HaftaBaglantilari, HaftaCipleri } from '@/components/koro/hafta-cipleri';
import { KulupBasligi } from '@/components/koro/kulup-basligi';
import { ClubListCard } from '@/features/clubs/components/club-list-card';
import { AGENDA_TIME_ZONE, groupByDay } from '@/features/events/agenda';
import { EventDays } from '@/features/events/components/event-agenda';
import { OrgActions } from '@/features/follows/components/org-actions';
import { HOME_PATH } from '@/features/home/seo';
import { JsonLd } from '@/features/public/components/json-ld';
import { BackLink, SECTION_TITLE } from '@/features/public/components/page-parts';
import {
  SectionError,
  SectionLoading,
  settleSection,
} from '@/features/public/components/section-states';
import { labelOr } from '@/features/public/labels';
import { CATEGORY_PARAM, UNIVERSITY_PARAM } from '@/features/public/list-filters';
import { EVENTS_PATH, universityClubsPath, universityPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import type { UniversityClubs } from '../data';
import { universityJsonLd } from '../seo';
import { type DepartmentView, groupByFaculty, type UniversityView } from '../view';

// `mb-0`: taban `main section` alt boşluğu bölüm aralarını büyütmesin.
const SECTION = 'mb-0 py-12 lg:py-16';
/** Başlığın altındaki ilk bölüm (S1 `koro-uni-liste`): üst boşluk her genişlikte 32 px. */
const FIRST_SECTION = cn(SECTION, 'pt-8 lg:pt-8');
const BAND = 'bg-secondary shadow-[0_0_0_100vmax_var(--secondary)] [clip-path:inset(0_-100vmax)]';
const MORE_LINK =
  'inline-flex min-h-11 items-center rounded-full font-semibold text-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';

/** Kampüsün etkinlik okuması: gün listesinin kartları ve etkinliği olan kategoriler (çoktan aza). */
export type CampusEvents = { cards: EtkinlikKartiVerisi[]; categories: string[] };

/**
 * Üniversite sayfası = kampüsün keşif sayfası (koro-design S1 `universite`; WEB-100 → WEB-109). Blok sırası: "← Ana
 * sayfa" → başlık (`KulupBasligi`: kısaltma amblemi, ad, şehir, "Takip et") → "Yaklaşan etkinlikler" (yerinde süzen
 * tarih çipleri, gün gün kartlar; kendi `<Suspense>` deliğinde iskelet, boş ve hata hâlleriyle) → "Kategoriler" bandı
 * (sayısız haplar, etkinlik listesine) → kulüpler (`ClubListCard` ızgarası, kartta eylem yok; "Tümünü gör" kulüp
 * listesine bu üniversitenin süzgeciyle) → en altta daraltılmış "Fakülteler ve bölümler".
 * Sayı satırı çizilmez (S1). Kişisel veri yok.
 */
export async function UniversityProfile({
  university,
  departments,
  clubs,
  events,
  url,
  now,
}: {
  university: UniversityView;
  departments: DepartmentView[];
  clubs: UniversityClubs;
  /** Etkinlik okuması; deliğin içinde beklenir. */
  events: () => Promise<CampusEvents>;
  url: string;
  /** İstek anı (gün listesinin "Bugün"ü). */
  now: number;
}) {
  const [t, tEvents, tClubCategories] = await Promise.all([
    getTranslations('universities'),
    getTranslations('events'),
    getTranslations('clubs.categories'),
  ]);
  const groups = groupByFaculty(university.faculties, departments);
  const campusQuery = { [UNIVERSITY_PARAM]: university.universityId };
  const shortAbbr =
    university.shortName && [...university.shortName].length <= 4
      ? university.shortName
      : undefined;
  return (
    <main id="main" className="-mt-3 sm:-mt-5">
      <JsonLd data={universityJsonLd(university, url)} />
      <BackLink href={HOME_PATH}>{t('backHome')}</BackLink>
      <KulupBasligi
        data={{
          id: university.universityId,
          name: university.name,
          ...(shortAbbr ? { abbr: shortAbbr } : {}),
          meta: [university.city],
          metaIcon: <MapPinIcon aria-hidden="true" className="size-4" />,
        }}
        actions={
          <OrgActions
            orgId={university.orgId}
            joinable={false}
            returnPath={universityPath(university.universityId)}
            layout="header"
            name={university.name}
          />
        }
      />

      <Suspense
        fallback={
          <section aria-labelledby="uni-yaklasan" className={FIRST_SECTION}>
            <h2 id="uni-yaklasan" className={SECTION_TITLE}>
              {t('upcoming')}
            </h2>
            <SectionLoading label={tEvents('loading')} className="mt-6" />
          </section>
        }
      >
        <CampusEventSections
          university={university}
          load={events}
          now={now}
          more={{ pathname: EVENTS_PATH, query: campusQuery }}
        />
      </Suspense>

      {clubs.items.length > 0 ? (
        <section aria-labelledby="uni-kulup" className={SECTION}>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2 id="uni-kulup" className={cn(SECTION_TITLE, 'mb-0')}>
              {t('clubsTitle')}
            </h2>
            <Link href={universityClubsPath(university.universityId)} className={MORE_LINK}>
              {t('allClubs')}
            </Link>
          </div>
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4">
            {clubs.items.map((club) => (
              <li key={club.orgId} className="min-w-0">
                <ClubListCard
                  club={club}
                  category={labelOr(tClubCategories, club.category)}
                  university={university.shortName ?? university.name}
                  headingLevel={3}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {groups.length > 0 ? (
        <details className="group mb-4">
          <summary className="inline-flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-2xl focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <h2 className="my-0 text-[17px] leading-6 font-bold tracking-normal">
              {t('facultiesTitle')}
            </h2>
            <span
              aria-hidden="true"
              className="size-2.5 rotate-45 border-r-2 border-b-2 border-current group-open:-rotate-135"
            />
          </summary>
          <div className="mt-4 flex flex-col gap-4">
            {groups.map((group) => (
              <FacultySection
                key={group.facultyId ?? 'other'}
                name={group.name ?? t('otherDepartments')}
                departments={group.departments}
              />
            ))}
          </div>
        </details>
      ) : null}
    </main>
  );
}

/** "Yaklaşan etkinlikler" (S1 `koro-hafta koro-uni-liste`) + "Kategoriler" bandı. */
async function CampusEventSections({
  university,
  load,
  now,
  more,
}: {
  university: UniversityView;
  load: () => Promise<CampusEvents>;
  now: number;
  more: { pathname: string; query: Record<string, string> };
}) {
  const [t, tHome, tEventCategories] = await Promise.all([
    getTranslations('universities'),
    getTranslations('home.week'),
    getTranslations('events.categories'),
  ]);
  const result = await settleSection(load);
  const today = dayKey(now, AGENDA_TIME_ZONE);
  const days = result.ok ? groupByDay(result.value.cards, now) : [];
  const moreClass = cn(MORE_LINK, 'col-start-2 row-start-1 justify-self-end md:col-start-3');
  const empty = bosCipler(
    days.map(({ day }) => day),
    today,
    AGENDA_TIME_ZONE,
  );
  return (
    <>
      <section aria-labelledby="uni-yaklasan" className={cn('koro-hafta-suzgec', FIRST_SECTION)}>
        <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 md:grid-cols-[auto_minmax(0,1fr)_auto]">
          <h2 id="uni-yaklasan" className={cn(SECTION_TITLE, 'col-start-1 row-start-1 mb-0')}>
            {t('upcoming')}
          </h2>
          {days.length > 0 ? (
            <>
              <HaftaCipleri className="col-span-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1" />
              <HaftaBaglantilari href={more} label={tHome('all')} className={moreClass} />
            </>
          ) : (
            <Link href={more} className={moreClass}>
              {tHome('all')}
            </Link>
          )}
        </div>
        {!result.ok ? (
          <SectionError />
        ) : days.length === 0 ? (
          <BosDurum
            kind="start"
            title={t('noEvents')}
            action={
              <OrgActions
                orgId={university.orgId}
                joinable={false}
                returnPath={universityPath(university.universityId)}
                pageOrgIds={[university.orgId]}
                cardTone="birincil"
              />
            }
          />
        ) : (
          <>
            <EventDays days={days} today={today} headingLevel={3} />
            {empty.length > 0 ? (
              <div data-bos={empty.join(' ')}>
                <BosDurum
                  kind="no-results"
                  title={t('filterEmpty')}
                  description={t('filterEmptyBody')}
                />
              </div>
            ) : null}
          </>
        )}
      </section>
      {result.ok && result.value.categories.length > 0 ? (
        <section aria-labelledby="uni-kategori" className={cn(SECTION, BAND)}>
          <h2 id="uni-kategori" className={SECTION_TITLE}>
            {t('categoriesTitle')}
          </h2>
          <ul className="m-0 flex list-none flex-wrap gap-3 p-0">
            {result.value.categories.map((category) => (
              <li key={category}>
                <Link
                  href={{
                    pathname: EVENTS_PATH,
                    query: {
                      [UNIVERSITY_PARAM]: university.universityId,
                      [CATEGORY_PARAM]: category,
                    },
                  }}
                  className="inline-flex min-h-13 items-center rounded-full border-[1.5px] bg-card px-6 text-[17px] leading-[22px] font-bold tracking-[-0.01em] text-foreground no-underline hover:border-primary hover:text-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-15 lg:px-8 lg:text-xl lg:leading-[26px]"
                >
                  {labelOr(tEventCategories, category)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

async function FacultySection({
  name,
  departments,
}: {
  name: string;
  departments: DepartmentView[];
}) {
  const [t, degrees] = await Promise.all([
    getTranslations('universities'),
    getTranslations('profile.degreeLevels'),
  ]);
  return (
    <section aria-label={name}>
      <h3 className="my-0 text-lg">{name}</h3>
      {departments.length > 0 ? (
        <ul className="mt-1 text-[15px] text-muted-foreground">
          {departments.map((d) => (
            <li key={d.departmentId}>
              {d.name} · {labelOr(degrees, d.degreeLevel)}
              {d.durationYears ? <> · {t('years', { count: d.durationYears })}</> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
