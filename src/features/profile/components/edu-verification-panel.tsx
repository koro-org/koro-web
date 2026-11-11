'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type KeyboardEvent, useId, useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { eduBirthDate, withBirthDate } from '@/features/birth-date/birth-date';
import { BirthDateField } from '@/features/birth-date/components/birth-date-field';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useRouter } from '@/i18n/navigation';
import { useListUniversities } from '@/lib/api/generated/endpoints/directory/directory';
import {
  useStartEduVerification,
  useSubmitEduDocument,
} from '@/lib/api/generated/endpoints/identity/identity';
import type { EduVerificationDTO, MyEduVerificationDTO } from '@/lib/api/generated/model';
import {
  listUniversitiesQueryQMax,
  ListUniversitiesQueryParams,
} from '@/lib/api/generated/zod/directory/directory.zod';
import {
  StartEduVerificationBody,
  SubmitEduDocumentBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { filled } from '@/lib/forms/schema';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * Öğrenci doğrulaması (bir yıl geçerli; yenilenebilir):
 * - `.edu.tr` adresiyle (`startEduVerification`): adrese tek kullanımlık bağlantı gider (24 saat); yanıt adres
 *   boşta olsun olmasın 202'dir (sızıntı yok), sonuç metni de tektir. Bağlantı `/dogrula/ogrenci`'de onaylanır.
 *   Alan adı tanınmayan üniversite: 422 `identity.edu_domain_unknown` → belgeyle doğrulama.
 * - Öğrenci belgesiyle (`submitEduDocument`; açık öğretim vb.): belge imzalı adrese yüklenir, platform ekibi
 *   inceler; aynı anda tek belge (409 `identity.edu_verification_pending`).
 * Adres maskelidir (`a***@ogr.x.edu.tr`); bu sayfa adresin tamamını hiç görmez.
 *
 * Doğum tarihi (BE-202, Q-52): hesapta yoksa (`birthDateNeeded` ← `getMe.birth_date` yok) iki formda da zorunlu alan,
 * `birth_date` gövdeye girer (Go: yoksa 422 `identity.birth_date_required`, alanda). Varsa alan yok, gönderilmez.
 */
export function EduVerificationPanel({
  verification,
  birthDateNeeded,
}: {
  verification: MyEduVerificationDTO;
  birthDateNeeded: boolean;
}) {
  const t = useTranslations('profile.edu');
  return (
    <>
      <EduStatus verification={verification} />
      <SectionCard aria-labelledby="edu-email-title">
        <h2 id="edu-email-title">{t('emailTitle')}</h2>
        <p>{t('emailIntro')}</p>
        <StartEduForm birthDateNeeded={birthDateNeeded} />
      </SectionCard>
      <SectionCard aria-labelledby="edu-document-title">
        <h2 id="edu-document-title">{t('documentTitle')}</h2>
        <p>{t('documentIntro')}</p>
        {verification.pending_document || verification.status === 'pending' ? (
          <p>{t('documentPending')}</p>
        ) : (
          <EduDocumentForm university={verification.university} birthDateNeeded={birthDateNeeded} />
        )}
      </SectionCard>
    </>
  );
}

function EduStatus({ verification: v }: { verification: MyEduVerificationDTO }) {
  const t = useTranslations('profile.edu');
  const format = useFormatter();
  const date = (value?: string) =>
    value ? (
      <time dateTime={value}>{format.dateTime(new Date(value), { dateStyle: 'medium' })}</time>
    ) : null;
  return (
    <SectionCard aria-labelledby="edu-status-title">
      <h2 id="edu-status-title">{t('statusTitle')}</h2>
      <DescriptionList>
        <dt>{t('status')}</dt>
        <dd>{t(`statuses.${v.status}`)}</dd>
        {v.university?.name ? (
          <>
            <dt>{t('university')}</dt>
            <dd>{v.university.name}</dd>
          </>
        ) : null}
        {v.method ? (
          <>
            <dt>{t('method')}</dt>
            <dd>{t(`methods.${v.method}`)}</dd>
          </>
        ) : null}
        {v.edu_email ? (
          <>
            <dt>{t('eduEmail')}</dt>
            <dd>{v.edu_email}</dd>
          </>
        ) : null}
        {v.verified_at ? (
          <>
            <dt>{t('verifiedAt')}</dt>
            <dd>{date(v.verified_at)}</dd>
          </>
        ) : null}
        {v.expires_at ? (
          <>
            <dt>{t('expiresAt')}</dt>
            <dd>{date(v.expires_at)}</dd>
          </>
        ) : null}
        {v.review_note ? (
          <>
            <dt>{t('reviewNote')}</dt>
            <dd>{v.review_note}</dd>
          </>
        ) : null}
      </DescriptionList>
      {v.pending_document ? <PendingDocument doc={v.pending_document} /> : null}
    </SectionCard>
  );
}

function PendingDocument({ doc }: { doc: EduVerificationDTO }) {
  const t = useTranslations('profile.edu');
  const format = useFormatter();
  return (
    <p>
      {t('pendingDocument', {
        university: doc.university?.name ?? '',
        date: format.dateTime(new Date(doc.submitted_at), { dateStyle: 'medium' }),
      })}
    </p>
  );
}

const startSchema = (birthDateNeeded: boolean) =>
  z.object({
    edu_email: filled(StartEduVerificationBody.shape.edu_email),
    birth_date: eduBirthDate(birthDateNeeded),
  });

function StartEduForm({ birthDateNeeded }: { birthDateNeeded: boolean }) {
  const t = useTranslations('profile.edu');
  const tb = useTranslations('birthDate');
  const guard = useStepUpGuard();
  const [sent, setSent] = useState(false);
  const { mutateAsync } = useStartEduVerification();
  const schema = useMemo(() => startSchema(birthDateNeeded), [birthDateNeeded]);
  const form = useApiForm(schema, { edu_email: '', birth_date: '' });
  if (sent) {
    return (
      <ResultPanel title={t('emailSentTitle')}>
        <p>{t('emailSentBody')}</p>
      </ResultPanel>
    );
  }
  return (
    <ApiForm
      id="edu-start"
      form={form}
      labels={{
        edu_email: t('eduEmailField'),
        ...(birthDateNeeded ? { birth_date: tb('field') } : {}),
      }}
      submit={({ edu_email, birth_date }) =>
        guard(async () =>
          okData(await mutateAsync({ data: withBirthDate({ edu_email }, birth_date) })),
        )
      }
      onSuccess={() => setSent(true)}
    >
      <TextField
        name="edu_email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        hint={t('eduEmailHint')}
        required
      />
      {birthDateNeeded ? <BirthDateField required /> : null}
      <SubmitButton>{t('emailSubmit')}</SubmitButton>
    </ApiForm>
  );
}

const documentSchema = (birthDateNeeded: boolean) =>
  z.object({
    university_id: SubmitEduDocumentBody.shape.university_id,
    file: fileSchema('edu_document'),
    birth_date: eduBirthDate(birthDateNeeded),
  });

function EduDocumentForm({
  university,
  birthDateNeeded,
}: {
  university?: MyEduVerificationDTO['university'];
  birthDateNeeded: boolean;
}) {
  const t = useTranslations('profile.edu');
  const tb = useTranslations('birthDate');
  const router = useRouter();
  const guard = useStepUpGuard();
  const { mutateAsync } = useSubmitEduDocument();
  const schema = useMemo(() => documentSchema(birthDateNeeded), [birthDateNeeded]);
  const form = useApiForm(schema, {
    university_id: university?.id ?? '',
    file: undefined,
    birth_date: '',
  });
  const [q, setQ] = useState('');
  const search = useListUniversities(
    { q, limit: 20, sort: 'name' },
    { query: { enabled: q.length > 0, select: (response) => okData(response).items } },
  );
  const results = (search.data ?? []).map((u) => ({
    value: u.university_id,
    label: `${u.name} (${u.city})`,
  }));
  const known =
    university?.id && !results.some((r) => r.value === university.id)
      ? [{ value: university.id, label: university.name ?? university.id }]
      : [];
  return (
    <ApiForm
      id="edu-document"
      form={form}
      labels={{
        university_id: t('universityField'),
        file: t('documentField'),
        ...(birthDateNeeded ? { birth_date: tb('field') } : {}),
      }}
      submit={({ university_id, file, birth_date }) =>
        guard(() =>
          uploadAndAttach(file, 'edu_document', async (fileId) =>
            okData(
              await mutateAsync({
                data: withBirthDate({ university_id, document_file_id: fileId }, birth_date),
              }),
            ),
          ),
        )
      }
      onSuccess={() => router.refresh()}
    >
      <UniversitySearch
        onSearch={setQ}
        searching={search.isFetching}
        empty={search.data?.length === 0}
        error={search.error}
      />
      <RadioGroup name="university_id" options={[...known, ...results]} required />
      <FileField
        name="file"
        accept={UPLOAD_RULES.edu_document.mime_types}
        hint={t('documentHint', { mb: maxMegabytes('edu_document') })}
        required
      />
      {birthDateNeeded ? <BirthDateField required /> : null}
      <SubmitButton>{t('documentSubmit')}</SubmitButton>
    </ApiForm>
  );
}

/**
 * Üniversite arama kutusu (public dizin, `listUniversities`; kişisel veri yok). Belge formunun içinde olduğundan
 * Enter formu göndermez, aramayı çalıştırır; sonuçlar formun üniversite seçenekleridir. Arama metni sözleşmenin
 * `q` kuralına (2–100 karakter) uymuyorsa istek gitmez.
 */
const qSchema = ListUniversitiesQueryParams.shape.q.unwrap().min(2);

function UniversitySearch({
  onSearch,
  searching,
  empty,
  error,
}: {
  onSearch: (q: string) => void;
  searching: boolean;
  empty: boolean;
  error: unknown;
}) {
  const t = useTranslations('profile.edu');
  const { tk, has } = useKeyTranslator();
  const inputId = useId();
  const [text, setText] = useState('');
  const search = () => {
    const value = text.trim();
    if (qSchema.safeParse(value).success) onSearch(value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      search();
    }
  };
  return (
    <div role="search">
      <label htmlFor={inputId}>{t('universitySearch')}</label>
      <input
        id={inputId}
        type="search"
        value={text}
        maxLength={listUniversitiesQueryQMax}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />{' '}
      <button type="button" onClick={search} className={buttonVariants({ variant: 'outline' })}>
        {t('universitySearchSubmit')}
      </button>
      <p role="status">
        {searching ? t('universitySearching') : empty ? t('universityNoResults') : null}
      </p>
      {error ? <p role="alert">{tk(problemMessageKey(error, has))}</p> : null}
    </div>
  );
}
