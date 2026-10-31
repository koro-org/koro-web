'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  RadioGroup,
  SelectField,
  SubmitButton,
  TextField,
} from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreateDepartment,
  adminCreateFaculty,
  adminCreateUniversity,
  adminPutUniversityEmailDomain,
  adminUpdateUniversity,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { EmailDomainDTO, UniversityDTO } from '@/lib/api/generated/model';
import {
  AdminCreateDepartmentBody,
  AdminCreateFacultyBody,
  AdminCreateUniversityBody,
  AdminPutUniversityEmailDomainBody,
  AdminUpdateUniversityBody,
} from '@/lib/api/generated/zod/directory/directory.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { normalizeEduDomain } from '../domain';

/**
 * Üniversite dizini yönetimi (03 §5.3 `directory.university.manage`, pad; WEB-015): üniversite ekle/güncelle, bölüm
 * ekle, fakülte ekle (`adminCreateFaculty`, BE-128), e-posta alan adı ekle/değiştir. Kurallar sözleşmeden; YÖK
 * kodu/fakülte/bölüm/alan adı çakışmaları Go'da (409). Org profili (ad, logo) üniversite panelinin profil sayfasındadır
 * (`updateOrg`). Toplu içe aktarma Go komutuyla (`koro seed reference`). Fakülte güncelleme/pasifleştirme ucu yok (BE
 * önerisi).
 */
const C = AdminCreateUniversityBody.shape;
const U = AdminUpdateUniversityBody.shape;
const D = AdminCreateDepartmentBody.shape;
const E = AdminPutUniversityEmailDomainBody.shape;
const F = AdminCreateFacultyBody.shape;

const TYPES = C.type.options;

function useTypeOptions() {
  const t = useTranslations('university.overview.types');
  return TYPES.map((value) => ({ value, label: t(value) }));
}

const createSchema = z.object({
  name: filled(C.name),
  short_name: blankAsUndefined(C.short_name),
  city: filled(C.city),
  type: C.type,
  yok_code: filled(C.yok_code),
  website_url: blankAsUndefined(C.website_url),
});

export function CreateUniversityForm() {
  const t = useTranslations('admin.universities.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const types = useTypeOptions();
  const form = useApiForm(createSchema, {
    name: '',
    short_name: '',
    city: '',
    yok_code: '',
    website_url: '',
  });
  return (
    <SectionCard aria-labelledby="admin-create-university-title">
      <h2 id="admin-create-university-title">{t('createTitle')}</h2>
      <ApiForm
        id="admin-create-university"
        form={form}
        labels={{
          name: t('name'),
          short_name: t('shortName'),
          city: t('city'),
          type: t('type'),
          yok_code: t('yokCode'),
          website_url: t('website'),
        }}
        submit={(body) =>
          guard(async () =>
            okData(await adminCreateUniversity(body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={(university) => router.push(ADMIN_PATHS.university(university.university_id))}
      >
        <TextField name="name" required />
        <TextField name="short_name" />
        <TextField name="city" required />
        <RadioGroup name="type" options={types} required />
        <TextField name="yok_code" required spellCheck={false} />
        <TextField name="website_url" type="url" />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

/** Kısa ad ve web adresi boş bırakılırsa `""` gider: sözleşmede "Empty string clears it" (yalnız değişen alanlar). */
const updateSchema = z.object({
  name: filled(U.name.unwrap()),
  short_name: U.short_name.unwrap(),
  city: filled(U.city.unwrap()),
  type: U.type.unwrap(),
  website_url: U.website_url.unwrap(),
  is_active: z.boolean(),
});

export function UpdateUniversityForm({ university: u }: { university: UniversityDTO }) {
  const t = useTranslations('admin.universities.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const types = useTypeOptions();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(updateSchema, {
    name: u.name,
    short_name: u.short_name ?? '',
    city: u.city,
    type: u.type,
    website_url: u.website_url ?? '',
    is_active: u.is_active,
  });
  return (
    <SectionCard aria-labelledby="admin-update-university-title">
      <h2 id="admin-update-university-title">{t('updateTitle')}</h2>
      <SavedStatus saved={saved} />
      <ApiForm
        id="admin-update-university"
        form={form}
        labels={{
          name: t('name'),
          short_name: t('shortName'),
          city: t('city'),
          type: t('type'),
          website_url: t('website'),
          is_active: t('isActive'),
        }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = dirtyValues(values, form.formState.dirtyFields);
            if (Object.keys(body).length === 0) return undefined;
            return okData(await adminUpdateUniversity(u.university_id, body));
          })
        }
        onSuccess={() => {
          setSaved(true);
          router.refresh();
        }}
      >
        <TextField name="name" required />
        <TextField name="short_name" hint={t('clearHint')} />
        <TextField name="city" required />
        <RadioGroup name="type" options={types} required />
        <TextField name="website_url" type="url" hint={t('clearHint')} />
        <CheckboxField name="is_active" hint={t('isActiveHint')} />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

const departmentSchema = z.object({
  name: filled(D.name),
  degree_level: D.degree_level,
  faculty_id: blankAsUndefined(D.faculty_id),
  duration_years: blankAsUndefined(z.coerce.number().pipe(D.duration_years.unwrap()).optional()),
  yok_program_code: blankAsUndefined(D.yok_program_code),
});

export function CreateDepartmentForm({
  university: u,
}: {
  university: Pick<UniversityDTO, 'university_id' | 'faculties'>;
}) {
  const t = useTranslations('admin.universities.departments');
  const tDegree = useTranslations('profile.degreeLevels');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState<string>();
  const form = useApiForm(departmentSchema, {
    name: '',
    faculty_id: '',
    duration_years: '',
    yok_program_code: '',
  });
  return (
    <SectionCard aria-labelledby="admin-create-department-title">
      <h3 id="admin-create-department-title">{t('createTitle')}</h3>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created', { name: created }) : null}
      </p>
      <ApiForm
        id="admin-create-department"
        form={form}
        labels={{
          name: t('name'),
          degree_level: t('degree'),
          faculty_id: t('faculty'),
          duration_years: t('duration'),
          yok_program_code: t('yokCode'),
        }}
        submit={(body) =>
          guard(async () =>
            okData(
              await adminCreateDepartment(u.university_id, body, {
                headers: idempotency.headers(body),
              }),
            ),
          )
        }
        onSuccess={(department) => {
          idempotency.reset();
          setCreated(department.name);
          form.reset();
          router.refresh();
        }}
      >
        <TextField name="name" required />
        <RadioGroup
          name="degree_level"
          options={D.degree_level.options.map((value) => ({ value, label: tDegree(value) }))}
          required
        />
        <SelectField
          name="faculty_id"
          empty={t('noFaculty')}
          options={u.faculties.map((f) => ({ value: f.faculty_id, label: f.name }))}
        />
        <TextField name="duration_years" type="number" inputMode="numeric" />
        <TextField name="yok_program_code" spellCheck={false} />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

const facultySchema = z.object({
  name: F.name.trim(),
  yok_code: blankAsUndefined(F.yok_code.unwrap().trim().optional()),
});

/**
 * Fakülte ekle (`adminCreateFaculty`, 201; aynı ad 409 `directory.faculty_exists`). Eklenen fakülte bölüm formunun
 * seçeneklerine sayfa yenilenince girer.
 */
export function CreateFacultyForm({ universityId }: { universityId: string }) {
  const t = useTranslations('admin.universities.faculties');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState<string>();
  const form = useApiForm(facultySchema, { name: '', yok_code: '' });
  return (
    <SectionCard aria-labelledby="admin-create-faculty-title">
      <h3 id="admin-create-faculty-title">{t('createTitle')}</h3>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created', { name: created }) : null}
      </p>
      <ApiForm
        id="admin-create-faculty"
        form={form}
        labels={{ name: t('name'), yok_code: t('yokCode') }}
        submit={(body) =>
          guard(async () =>
            okData(
              await adminCreateFaculty(universityId, body, { headers: idempotency.headers(body) }),
            ),
          )
        }
        onSuccess={(faculty) => {
          idempotency.reset();
          setCreated(faculty.name);
          form.reset();
          router.refresh();
        }}
      >
        <TextField name="name" required />
        <TextField name="yok_code" spellCheck={false} autoComplete="off" />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

const domainSchema = z.object({
  domain: z.string().transform((value, ctx): string => {
    const domain = normalizeEduDomain(value);
    if (!domain) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.format });
      return z.NEVER;
    }
    return domain;
  }),
  domain_kind: E.domain_kind,
  is_active: E.is_active,
});

/**
 * E-posta alan adları: mevcutlar (`adminListUniversityEmailDomains`, BE-128; sayfa sunucuda okur, alan adına göre) ve
 * ekle/değiştir (`adminPutUniversityEmailDomain`; aynı alan adı yeniden gönderilince türü/etkinliği güncellenir,
 * başarıda liste yenilenir).
 */
export function EmailDomainForm({
  universityId,
  domains,
}: {
  universityId: string;
  domains: readonly EmailDomainDTO[];
}) {
  const t = useTranslations('admin.universities.domains');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState<EmailDomainDTO>();
  const form = useApiForm(domainSchema, { domain: '', is_active: true });
  return (
    <SectionCard aria-labelledby="admin-email-domain-title">
      <h3 id="admin-email-domain-title">{t('title')}</h3>
      <p>{t('intro')}</p>
      {domains.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <ul aria-label={t('listLabel')}>
          {domains.map((d) => (
            <li key={d.domain}>
              <code>{d.domain}</code> · {t(`kinds.${d.domain_kind}`)} ·{' '}
              {d.is_active ? t('active') : t('inactive')}
            </li>
          ))}
        </ul>
      )}
      <p role="status">
        {saved
          ? t(saved.is_active ? 'savedActive' : 'savedInactive', {
              domain: saved.domain,
              kind: t(`kinds.${saved.domain_kind}`),
            })
          : null}
      </p>
      <ApiForm
        id="admin-email-domain"
        form={form}
        labels={{ domain: t('domain'), domain_kind: t('kind'), is_active: t('isActive') }}
        submit={({ domain, ...body }) =>
          guard(async () => okData(await adminPutUniversityEmailDomain(universityId, domain, body)))
        }
        onSuccess={(domain) => {
          setSaved(domain);
          router.refresh();
        }}
      >
        <TextField
          name="domain"
          hint={t('domainHint')}
          autoCapitalize="off"
          spellCheck={false}
          required
        />
        <RadioGroup
          name="domain_kind"
          options={E.domain_kind.options.map((value) => ({ value, label: t(`kinds.${value}`) }))}
          required
        />
        <CheckboxField name="is_active" />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
