import 'server-only';

import { getFormatter, getTranslations } from 'next-intl/server';

import {
  type DepartmentOption,
  loadDepartments,
  loadUniversityCatalog,
} from '@/features/profile/catalog';
import { loadUniversity, loadUniversityClubOptions } from '@/features/universities/data';
import type { Locale } from '@/i18n/routing';
import type { ClubStats } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

import type { StatsFilterField, StatsFilterSet } from '../components/parts';
import {
  CLASS_YEARS,
  isFiltered,
  keepKnown,
  NO_FILTERS,
  reject,
  STATS_CLUB_CATEGORIES,
  type StatsFilters,
} from '../filters';
import type { StatsRange } from '../range';
import type { StatsRead } from './read';

/**
 * Panel süzgeçlerinin seçenekleri ve alanları (WEB-085). Seçenekler public dizinden (önbellekli katalog
 * yükleyicileri; kişisel veri yok) ya da kulüpte yanıtın kendi etkinliklerinden (Go: "web picks it from the range's
 * items"). Listede olmayan değer Go'ya gitmeden düşer (`keepKnown`): seçili görünen = uygulanan. Liste okunamazsa
 * (Go 4xx/5xx) alan "seçenekler yüklenemedi" der ve karar Go'nundur; istatistikler yine görünür.
 */
type Option = { value: string; label: string };
type Outcome = Pick<StatsRead<unknown>, 'rejected' | 'applied'>;

async function optional<T>(load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiError) return undefined;
    throw error;
  }
}

const departmentOptions = (items: readonly DepartmentOption[]): Option[] =>
  items
    .map((d) => ({ value: d.departmentId, label: d.name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'tr'));

function field(
  key: StatsFilterField['key'],
  outcome: Outcome,
  rest: Omit<StatsFilterField, 'key' | 'value' | 'rejected'>,
): StatsFilterField {
  return { key, value: outcome.applied[key], rejected: outcome.rejected[key], ...rest };
}

function filterSet(
  fields: StatsFilterField[],
  note: string,
  range: StatsRange,
  outcome: Outcome,
): StatsFilterSet {
  return {
    fields,
    note,
    rangeQuery: range.query,
    active: isFiltered(outcome.applied),
  };
}

// --- Şirket: üniversite, bölüm (seçili üniversitenin), sınıf, kulüp kategorisi ---

export type CompanyFilterOptions = {
  filters: StatsFilters;
  universities?: Option[];
  departments?: Option[];
};

export async function companyFilterOptions(
  filters: StatsFilters,
  locale: Locale,
): Promise<CompanyFilterOptions> {
  const catalog = await optional(() => loadUniversityCatalog(locale));
  const universities = catalog?.map((u) => ({ value: u.universityId, label: u.name }));
  let out = keepKnown(
    filters,
    'university_id',
    universities?.map((u) => u.value),
  );
  const university = out.query.university_id;
  if (!university) {
    if (out.query.department_id) out = reject(out, 'department_id', 'needsUniversity');
    return { filters: out, universities };
  }
  const list = await optional(() => loadDepartments(university, locale));
  const departments = list ? departmentOptions(list) : undefined;
  out = keepKnown(
    out,
    'department_id',
    departments?.map((d) => d.value),
  );
  return { filters: out, universities, departments };
}

export async function companyFilterSet(
  options: CompanyFilterOptions,
  outcome: Outcome,
  range: StatsRange,
): Promise<StatsFilterSet> {
  const [t, tCategories] = await Promise.all([
    getTranslations('stats'),
    getTranslations('clubs.categories'),
  ]);
  const unavailable = t('filters.optionsUnavailable');
  return filterSet(
    [
      field('university_id', outcome, {
        label: t('filters.university'),
        options: options.universities ?? [],
        unavailable: options.universities ? undefined : unavailable,
      }),
      field('department_id', outcome, {
        label: t('filters.department'),
        options: options.departments ?? [],
        unavailable: !outcome.applied.university_id
          ? t('filters.departmentNeedsUniversity')
          : options.departments
            ? undefined
            : unavailable,
      }),
      field('class_year', outcome, {
        label: t('filters.classYear'),
        options: CLASS_YEARS.map((year) => ({
          value: year,
          label: t('filters.classYearOption', { year }),
        })),
      }),
      field('club_category', outcome, {
        label: t('filters.clubCategory'),
        hint: t('filters.clubCategoryHint'),
        options: STATS_CLUB_CATEGORIES.map((value) => ({ value, label: tCategories(value) })),
      }),
    ],
    t('filters.notes.company', {
      audience: t('company.audience.title'),
      dispatches: t('company.dispatches.title'),
    }),
    range,
    outcome,
  );
}

// --- Üniversite: fakülte ya da bölüm, kulüp ---

export type UniversityFilterOptions = {
  filters: StatsFilters;
  faculties?: Option[];
  departments?: Option[];
  clubs?: Option[];
};

/** `universityId` yoksa (katalog kaydı bulunmadı) süzgeç yok: seçenek listesi kurulamaz. */
export async function universityFilterOptions(
  filters: StatsFilters,
  universityId: string | undefined,
  locale: Locale,
): Promise<UniversityFilterOptions> {
  if (!universityId) return { filters: NO_FILTERS };
  const [university, departmentList, clubList] = await Promise.all([
    optional(() => loadUniversity(universityId)),
    optional(() => loadDepartments(universityId, locale)),
    optional(() => loadUniversityClubOptions(universityId)),
  ]);
  const faculties = university?.faculties.map((f) => ({ value: f.facultyId, label: f.name }));
  const departments = departmentList ? departmentOptions(departmentList) : undefined;
  const clubs = clubList?.map((c) => ({ value: c.clubId, label: c.name }));
  let out = keepKnown(
    filters,
    'faculty_id',
    faculties?.map((o) => o.value),
  );
  out = keepKnown(
    out,
    'department_id',
    departments?.map((o) => o.value),
  );
  out = keepKnown(
    out,
    'club_id',
    clubs?.map((o) => o.value),
  );
  return { filters: out, faculties, departments, clubs };
}

export async function universityFilterSet(
  options: UniversityFilterOptions,
  outcome: Outcome,
  range: StatsRange,
): Promise<StatsFilterSet> {
  const t = await getTranslations('stats');
  const unavailable = t('filters.optionsUnavailable');
  const select = (
    key: 'faculty_id' | 'department_id' | 'club_id',
    label: string,
    list: Option[] | undefined,
    hint?: string,
  ) =>
    field(key, outcome, {
      label,
      hint,
      options: list ?? [],
      unavailable: list ? undefined : unavailable,
    });
  return filterSet(
    [
      select(
        'faculty_id',
        t('filters.faculty'),
        options.faculties,
        t('filters.facultyOrDepartment'),
      ),
      select('department_id', t('filters.department'), options.departments),
      select('club_id', t('filters.club'), options.clubs),
    ],
    t('filters.notes.university', {
      students: t('university.students.title'),
      clubs: t('university.clubs.title'),
    }),
    range,
    outcome,
  );
}

// --- Kulüp: dönemin etkinliklerinden biri ---

export async function clubFilterSet(
  stats: ClubStats,
  outcome: Outcome,
  range: StatsRange,
): Promise<StatsFilterSet> {
  const [t, format] = await Promise.all([getTranslations('stats'), getFormatter()]);
  return filterSet(
    [
      field('event_id', outcome, {
        label: t('filters.event'),
        hint: t('filters.eventHint'),
        options: stats.events.items.map((e) => ({
          value: e.event_id,
          label: t('filters.eventOption', {
            title: e.title,
            date: format.dateTime(new Date(e.starts_at), { dateStyle: 'medium' }),
          }),
        })),
      }),
    ],
    t('filters.notes.club', {
      events: t('club.events.title'),
    }),
    range,
    outcome,
  );
}
