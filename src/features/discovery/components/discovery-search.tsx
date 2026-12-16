'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { BosDurum } from '@/components/koro/bos-durum';
import { KartIskeletleri } from '@/components/koro/panel/panel-p2';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { COMMON_LANGUAGES } from '@/features/profile/components/languages-form';
import { Link } from '@/i18n/navigation';
import { listDepartments } from '@/lib/api/generated/endpoints/directory/directory';
import { searchDiscovery } from '@/lib/api/generated/endpoints/discovery/discovery';
import type { DiscoveryProfileList, SearchDiscoveryParams } from '@/lib/api/generated/model';
import { SearchDiscoveryDegreeLevel } from '@/lib/api/generated/model';
import { listDepartmentsQueryLimitMax } from '@/lib/api/generated/zod/directory/directory.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { useApiForm } from '@/lib/forms/use-api-form';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { AnonProfileCard } from './anon-profile';

/**
 * Keşif araması (`searchDiscovery`; WEB-013, BE-051/102 → WEB-114 koro-design `kesif.html`). **KVKK:** ölçütler ve
 * sonuçlar yalnız bu bileşenin belleğindedir — adres çubuğuna, geçmişe, sorgu önbelleğine, tarayıcı deposuna
 * yazılmaz; sayfadan çıkınca kaybolur. Her arama Go'da denetlenir ve `search` hız sınırına girer (yalnız "Ara"
 * düğmesiyle). Sonuçlar takma adlı düzey 2 profil kartlarıdır (ayrıntı ve iletişim talebi profil sayfasında). Hâller:
 * aranmadı · sonuç · 10'dan az (Go `below_threshold`) · boş · hak yok (403 `entitlements.not_entitled`) · yükleniyor.
 * Seçenek listeleri herkese açık dizin verisidir (üniversite, beceri; bölüm seçilen üniversiteden).
 */
const DEGREES = Object.values(SearchDiscoveryDegreeLevel);
const CLASS_YEARS = ['1', '2', '3', '4', '5', '6'] as const;

/** Boş = süzgeç yok; dolu değer yalnız verilen seçeneklerden. */
const optionalChoice = (values: readonly string[]) =>
  z.string().refine((value) => value === '' || values.includes(value));

export type DiscoveryOption = { value: string; label: string };

type Search = { params: SearchDiscoveryParams; first: DiscoveryProfileList; generation: number };

const selectClassName = cn(
  fieldClasses.control,
  'w-auto max-w-full rounded-[10px] pr-8 font-medium disabled:opacity-60',
);

/** Satır içi süzgeç seçicisi (`koro-secim-kucuk`): görünür etiket yok (ekran okuyucuya `sr-only`). */
function InlineSelect({
  name,
  label,
  all,
  options,
  disabled,
}: {
  name: string;
  label: string;
  all: string;
  options: readonly DiscoveryOption[];
  disabled?: boolean;
}) {
  const { register } = useFormContext();
  const id = `kesif-${name}`;
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} className={selectClassName} disabled={disabled} {...register(name)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </>
  );
}

/** Seçilen üniversitenin bölümleri (herkese açık dizin; ham istek, bellekte). Üniversite yokken kapalı. */
function DepartmentSelect({ label, all }: { label: string; all: string }) {
  const { control, setValue } = useFormContext();
  const universityId = useWatch({ control, name: 'university_id' }) as string;
  const [departments, setDepartments] = useState<{ id: string; list: DiscoveryOption[] }>();
  useEffect(() => {
    setValue('department_id', '');
    if (!universityId) return;
    const controller = new AbortController();
    listDepartments(
      universityId,
      { limit: listDepartmentsQueryLimitMax },
      { ...NO_STORE, signal: controller.signal },
    )
      .then((res) => {
        const page = okData(res);
        setDepartments({
          id: universityId,
          list: page.items.map((d) => ({ value: d.department_id, label: d.name })),
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [universityId, setValue]);
  const options = departments && departments.id === universityId ? departments.list : [];
  return (
    <InlineSelect
      name="department_id"
      label={label}
      all={all}
      options={options}
      disabled={!universityId}
    />
  );
}

export function DiscoverySearch({
  orgId,
  universities,
  skills,
  admin,
}: {
  orgId: string;
  universities: readonly DiscoveryOption[];
  skills: readonly DiscoveryOption[];
  /** Hak satın alma bağlantısı (yönetici ipucu; Go yine denetler). */
  admin: boolean;
}) {
  const t = useTranslations('discovery.search');
  const tDegree = useTranslations('profile.degreeLevels');
  const tLang = useTranslations('profile.languageNames');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const [forbidden, setForbidden] = useState(false);
  const schema = useMemo(
    () =>
      z.object({
        university_id: optionalChoice(universities.map((u) => u.value)),
        department_id: z.string(),
        class_year: optionalChoice(CLASS_YEARS),
        degree_level: optionalChoice(DEGREES),
        skill_id: optionalChoice(skills.map((s) => s.value)),
        language_code: optionalChoice(COMMON_LANGUAGES),
      }),
    [universities, skills],
  );
  const defaults = {
    university_id: '',
    department_id: '',
    class_year: '',
    degree_level: '',
    skill_id: '',
    language_code: '',
  };
  const form = useApiForm(schema, defaults);
  const widen = () => {
    form.reset(defaults);
    setSearch(undefined);
    document.getElementById('kesif-university_id')?.focus();
  };
  return (
    <>
      <ApiForm
        id="discovery-search"
        form={form}
        aria-label={t('filterLabel')}
        labels={{
          university_id: t('university'),
          department_id: t('department'),
          class_year: t('classYear'),
          degree_level: t('degree'),
          skill_id: t('skill'),
          language_code: t('language'),
        }}
        submit={(values) =>
          guard(async () => {
            const params: SearchDiscoveryParams = {
              ...(values.university_id ? { university_id: [values.university_id] } : {}),
              ...(values.department_id ? { department_id: [values.department_id] } : {}),
              ...(values.class_year ? { class_year: [Number(values.class_year)] } : {}),
              ...(values.degree_level
                ? { degree_level: values.degree_level as SearchDiscoveryDegreeLevel }
                : {}),
              ...(values.skill_id ? { skill_id: [values.skill_id] } : {}),
              ...(values.language_code ? { language_code: [values.language_code] } : {}),
            };
            try {
              const first = okData(
                await searchDiscovery(orgId, { ...params, limit: ORG_PAGE_SIZE }),
              );
              setForbidden(false);
              return { params, first };
            } catch (error) {
              if (error instanceof ApiError && error.code === 'entitlements.not_entitled') {
                setForbidden(true);
                setSearch(undefined);
              }
              throw error;
            }
          })
        }
        onSuccess={(result) =>
          setSearch((s) => ({ ...result, generation: (s?.generation ?? 0) + 1 }))
        }
      >
        <div className="flex flex-col gap-3">
          <div
            role="group"
            aria-label={t('filterGroup')}
            className="flex flex-wrap items-center gap-x-3 gap-y-2"
          >
            <InlineSelect
              name="university_id"
              label={t('university')}
              all={t('allUniversities')}
              options={universities}
            />
            <DepartmentSelect label={t('department')} all={t('allDepartments')} />
            <InlineSelect
              name="class_year"
              label={t('classYear')}
              all={t('allClassYears')}
              options={CLASS_YEARS.map((value) => ({
                value,
                label: t('classYearValue', { year: value }),
              }))}
            />
            <InlineSelect
              name="degree_level"
              label={t('degree')}
              all={t('allDegrees')}
              options={DEGREES.map((value) => ({ value, label: tDegree(value) }))}
            />
            <InlineSelect
              name="skill_id"
              label={t('skill')}
              all={t('allSkills')}
              options={skills}
            />
            <InlineSelect
              name="language_code"
              label={t('language')}
              all={t('allLanguages')}
              options={COMMON_LANGUAGES.map((value) => ({ value, label: tLang(value) }))}
            />
            <SubmitButton>{t('submit')}</SubmitButton>
          </div>
          <p className={ikincilClassName}>{t('auditNote')}</p>
        </div>
      </ApiForm>
      <DiscoveryOutcome
        orgId={orgId}
        search={search}
        forbidden={forbidden}
        admin={admin}
        pending={form.formState.isSubmitting}
        onWiden={widen}
      />
    </>
  );
}

function DiscoveryOutcome({
  orgId,
  search,
  forbidden,
  admin,
  pending,
  onWiden,
}: {
  orgId: string;
  pending: boolean;
  search?: Search;
  forbidden: boolean;
  admin: boolean;
  onWiden: () => void;
}) {
  const t = useTranslations('discovery.search');
  const tErr = useTranslations('errorPages');
  if (forbidden) {
    return (
      <BosDurum
        kind="start"
        title={t('noAccess.title')}
        description={t('noAccess.body')}
        action={
          admin ? (
            <Link
              href={{
                pathname: orgPanelPaths('company', orgId).offerings,
                query: { kategori: 'discovery_access' },
              }}
              className={buttonVariants({ size: 'sm' })}
            >
              {t('noAccess.buy')}
            </Link>
          ) : (
            <span className={ikincilClassName}>{t('noAccess.adminOnly')}</span>
          )
        }
      />
    );
  }
  if (pending) return <KartIskeletleri adet={3} label={tErr('loading')} />;
  if (!search) {
    return <BosDurum kind="start" title={t('idle.title')} description={t('idle.body')} />;
  }
  if (search.first.below_threshold || search.first.items.length === 0) {
    const below = search.first.below_threshold;
    return (
      <BosDurum
        kind="start"
        title={below ? t('belowThreshold.title') : t('empty.title')}
        description={below ? t('belowThreshold.body') : t('empty.body')}
        action={
          <button type="button" onClick={onWiden} className={buttonVariants({ size: 'sm' })}>
            {t('widen')}
          </button>
        }
      />
    );
  }
  return (
    <DiscoveryResults
      key={search.generation}
      orgId={orgId}
      params={search.params}
      first={search.first}
    />
  );
}

function DiscoveryResults({
  orgId,
  params,
  first,
}: {
  orgId: string;
  params: SearchDiscoveryParams;
  first: DiscoveryProfileList;
}) {
  const t = useTranslations('discovery.search');
  const pages = useCursorPages(first, (cursor) =>
    searchDiscovery(orgId, { ...params, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId).company;
  return (
    <section aria-label={t('resultsTitle')} aria-live="polite">
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4 p-0">
        {pages.items.map((profile) => (
          <li key={profile.anon_id} className="min-w-0">
            <AnonProfileCard profile={profile} href={paths.discoveryProfile(profile.anon_id)} />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </section>
  );
}
