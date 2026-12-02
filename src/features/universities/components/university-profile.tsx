import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { CipBaglanti, CipGrubu } from '@/components/koro/cip';
import { DateChips } from '@/components/koro/date-chips';
import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { KulupBasligi } from '@/components/koro/kulup-basligi';
import { ClubGrid } from '@/features/clubs/components/club-grid';
import { OrgActions } from '@/features/follows/components/org-actions';
import { EventCardGrid } from '@/features/public/components/event-card-grid';
import { JsonLd } from '@/features/public/components/json-ld';
import { labelOr } from '@/features/public/labels';
import { CATEGORY_PARAM, UNIVERSITY_PARAM } from '@/features/public/list-filters';
import { EVENTS_PATH, universityClubsPath, universityPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { UniversityClubs } from '../data';
import { universityJsonLd } from '../seo';
import { type DepartmentView, groupByFaculty, type UniversityView } from '../view';

/** Kategori çipi: etkinlik kategorisi ve kampüsün yaklaşan etkinliklerindeki sayısı (tam değilse yok). */
export type UniversityCategory = { category: string; count?: number };

const sectionTitle = 'mb-4 text-2xl leading-[30px] font-bold sm:text-[32px] sm:leading-[38px]';
const moreLink =
  'inline-flex min-h-11 items-center text-[15px] font-semibold text-primary underline-offset-2 hover:underline';

/**
 * Üniversite sayfası = kampüsün keşif sayfası (WEB-100; 07 §3.1, AS §4.5; Luma şehir sayfası deseni). Blok sırası:
 * başlık (`KulupBasligi`: amblem, ad, tek satır bilgi, "Takip et") → tarih çipleri (kampüse süzülmüş etkinlik
 * listesine) → "Bu hafta" kart şeridi (bu hafta yoksa "Yaklaşan etkinlikler") → kategoriler (sayılı) → kulüp ızgarası
 * ("Tümünü gör") → en altta daraltılmış "Fakülteler ve bölümler". Kurumsal tanıtım, temsilci ve ödeme bilgisi yok.
 * Boş bölüm çizilmez (07 ilke 6); etkinlik hiç yoksa tek `BosDurum`. Kişisel veri yok.
 */
export async function UniversityProfile({
  university,
  departments,
  clubs,
  events,
  thisWeek,
  categories,
  upcomingCount,
  url,
  now,
}: {
  university: UniversityView;
  departments: DepartmentView[];
  clubs: UniversityClubs;
  /** Şerit kartları: bu haftanınkiler, yoksa yaklaşanların ilki (en çok 8). */
  events: readonly EtkinlikKartiVerisi[];
  /** `events` bu haftanın etkinlikleri mi ("Bu hafta" başlığı). */
  thisWeek: boolean;
  categories: readonly UniversityCategory[];
  /** Yaklaşan etkinlik sayısı; Go tam sayıyı vermediyse (sonraki sayfa var) `undefined` → bilgi satırında yok. */
  upcomingCount?: number;
  url: string;
  now?: number;
}) {
  const [t, tKoro, tEventCategories] = await Promise.all([
    getTranslations('universities'),
    getTranslations('koro.university'),
    getTranslations('events.categories'),
  ]);
  const groups = groupByFaculty(university.faculties, departments);
  const campusQuery = { [UNIVERSITY_PARAM]: university.universityId };
  const shortAbbr =
    university.shortName && [...university.shortName].length <= 4
      ? university.shortName
      : undefined;
  const clubCount = clubs.hasMore ? undefined : clubs.items.length;
  return (
    <main id="main">
      <JsonLd data={universityJsonLd(university, url)} />
      <KulupBasligi
        data={{
          id: university.universityId,
          name: university.name,
          ...(shortAbbr ? { abbr: shortAbbr } : {}),
          meta: [
            university.city,
            upcomingCount ? tKoro('upcoming', { count: upcomingCount }) : undefined,
            clubCount ? t('clubCount', { count: clubCount }) : undefined,
          ],
        }}
        actions={
          <OrgActions
            orgId={university.orgId}
            joinable={false}
            returnPath={universityPath(university.universityId)}
            layout="header"
          />
        }
      />

      <DateChips path={EVENTS_PATH} query={campusQuery} className="mb-8" />

      <section aria-labelledby="university-events" className="mb-12">
        <h2 id="university-events" className={sectionTitle}>
          {t(thisWeek ? 'thisWeek' : 'upcoming')}
        </h2>
        {events.length > 0 ? (
          <>
            <EventCardGrid events={events} {...(now !== undefined ? { now } : {})} />
            <Link
              href={{ pathname: EVENTS_PATH, query: campusQuery }}
              className={`${moreLink} mt-4`}
            >
              {t('allEvents')}
            </Link>
          </>
        ) : (
          <BosDurum kind="start" title={t('noEvents')} />
        )}
      </section>

      {categories.length > 0 ? (
        <section aria-labelledby="university-categories" className="mb-12">
          <h2 id="university-categories" className={sectionTitle}>
            {t('categoriesTitle')}
          </h2>
          <CipGrubu label={t('categoriesTitle')}>
            {categories.map(({ category, count }) => (
              <CipBaglanti
                key={category}
                href={{
                  pathname: EVENTS_PATH,
                  query: { ...campusQuery, [CATEGORY_PARAM]: category },
                }}
              >
                {labelOr(tEventCategories, category)}
                {count !== undefined ? (
                  <span className="font-medium tabular-nums opacity-70">{count}</span>
                ) : null}
              </CipBaglanti>
            ))}
          </CipGrubu>
        </section>
      ) : null}

      {clubs.items.length > 0 ? (
        <section aria-labelledby="university-clubs" className="mb-12">
          <h2 id="university-clubs" className={sectionTitle}>
            {t('clubsTitle')}
          </h2>
          <ClubGrid
            clubs={clubs.items}
            headingLevel={3}
            followReturnPath={universityPath(university.universityId)}
          />
          {clubs.hasMore ? (
            <Link
              href={universityClubsPath(university.universityId)}
              className={`${moreLink} mt-4`}
            >
              {t('allClubs')}
            </Link>
          ) : null}
        </section>
      ) : null}

      {groups.length > 0 ? (
        <details className="mb-12">
          <summary className="inline-flex min-h-11 cursor-pointer items-center">
            <h2 className="my-0 text-xl">{t('facultiesTitle')}</h2>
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
