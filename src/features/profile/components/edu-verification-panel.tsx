'use client';

import { BadgeCheckIcon, ClockIcon, MailIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type KeyboardEvent, useId, useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DurumKarti } from '@/components/koro/durum-karti';
import { buttonVariants } from '@/components/ui/button';
import { FieldError, fieldClasses } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { eduBirthDate, withBirthDate } from '@/features/birth-date/birth-date';
import { BirthDateField } from '@/features/birth-date/components/birth-date-field';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { Link, useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useListUniversities } from '@/lib/api/generated/endpoints/directory/directory';
import {
  useStartEduVerification,
  useSubmitEduDocument,
} from '@/lib/api/generated/endpoints/identity/identity';
import type { MyEduVerificationDTO } from '@/lib/api/generated/model';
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
import { withRateLimitMessage } from '@/lib/forms/problem-fields';
import { filled } from '@/lib/forms/schema';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { PROFILE_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

/**
 * Öğrenci doğrulaması (bir yıl geçerli; yenilenebilir):
 * - `.edu.tr` adresiyle (`startEduVerification`): adrese tek kullanımlık bağlantı gider (24 saat); yanıt adres
 *   boşta olsun olmasın 202'dir (sızıntı yok), sonuç metni de tektir. Bağlantı `/dogrula/ogrenci`'de onaylanır.
 *   Alan adı tanınmayan üniversite: 422 `identity.edu_domain_unknown` → belgeyle doğrulama.
 * - Öğrenci belgesiyle (`submitEduDocument`; açık öğretim vb.): belge imzalı adrese yüklenir, platform ekibi
 *   inceler; aynı anda tek belge (409 `identity.edu_verification_pending`).
 * Kayıtlı adres maskelidir (`a***@ogr.x.edu.tr`); "bağlantı gönderdik" ekranındaki adres yalnız formun belleğindendir.
 *
 * Görünüm koro-design B15 (WEB-110): durum kartı (doğrulanmadı / inceleniyor / doğrulandı + geçerlilik / süresi doldu
 * / belge reddedildi + inceleme notu) ve yöntem seçimi (radyo: üniversite e-postası ya da öğrenci belgesi; seçilen
 * yöntemin formu). İncelemede ya da doğrulanmışken form yok. Belge taraması gönderimin içindedir (düğme meşgul;
 * DTO'da tarama durumu yok); tarama reddi Go'nun kodu olarak hata özetinde.
 *
 * Doğum tarihi (BE-202, Q-52): hesapta yoksa (`birthDateNeeded` ← `getMe.birth_date` yok) iki formda da zorunlu alan,
 * `birth_date` gövdeye girer (Go: yoksa 422 `identity.birth_date_required`, alanda). Varsa alan yok, gönderilmez.
 */
export function EduVerificationPanel({
  verification: v,
  birthDateNeeded,
}: {
  verification: MyEduVerificationDTO;
  birthDateNeeded: boolean;
}) {
  const t = useTranslations('profile.edu');
  const format = useFormatter();
  const [method, setMethod] = useState<'email' | 'document'>('email');
  const [sent, setSent] = useState<SentLink>();
  const methodName = useId();

  if (sent) return <LinkSent sent={sent} />;
  if (v.status === 'pending' || v.pending_document) {
    return (
      <DurumKarti tone="bilgi" icon={ClockIcon} title={t('reviewTitle')}>
        {t('reviewBody')}
      </DurumKarti>
    );
  }
  if (v.status === 'verified') {
    return (
      <>
        <DurumKarti tone="basari" icon={BadgeCheckIcon} title={t('verifiedTitle')}>
          {v.expires_at
            ? t('verifiedUntil', {
                date: format.dateTime(new Date(v.expires_at), { dateStyle: 'long' }),
              })
            : null}
        </DurumKarti>
        <p className="mt-5">
          <Link href={PROFILE_PATH} className={buttonVariants()}>
            {t('profileLink')}
          </Link>
        </p>
      </>
    );
  }
  const card =
    v.status === 'lapsed' ? (
      <DurumKarti tone="uyari" title={t('lapsedTitle')}>
        {t('lapsedBody')}
      </DurumKarti>
    ) : v.status === 'rejected' ? (
      <DurumKarti tone="hata" title={t('rejectedTitle')}>
        <p>{t('rejectedBody')}</p>
        {v.review_note ? <p>{t('reviewNote', { note: v.review_note })}</p> : null}
      </DurumKarti>
    ) : (
      <DurumKarti tone="bilgi" icon={BadgeCheckIcon} title={t('noneTitle')}>
        {birthDateNeeded ? t('birthDateFirst') : t('noneBody')}
      </DurumKarti>
    );
  return (
    <>
      {card}
      <fieldset className="mt-6 mb-5 flex min-w-0 flex-col gap-1 border-0 p-0">
        <legend className="mb-3 p-0 text-sm font-semibold">{t('method')}</legend>
        {(['email', 'document'] as const).map((value) => (
          <label key={value} className={fieldClasses.choice}>
            <input
              type="radio"
              name={methodName}
              value={value}
              checked={method === value}
              onChange={() => setMethod(value)}
              className={fieldClasses.choiceInput}
            />
            <span className={fieldClasses.choiceLabel}>{t(`methods.${METHOD_KEY[value]}`)}</span>
          </label>
        ))}
      </fieldset>
      {/* Girdiler sayfa sütununun genişliğinde (S1 `koro-girdi`), ortak 576 px sınırı burada yok. */}
      <div className="[&_input]:max-w-none">
        {method === 'email' ? (
          <StartEduForm birthDateNeeded={birthDateNeeded} onSent={setSent} />
        ) : (
          <EduDocumentForm university={v.university} birthDateNeeded={birthDateNeeded} />
        )}
      </div>
    </>
  );
}

const METHOD_KEY = { email: 'edu_email', document: 'document' } as const;

type SentLink = { email: string; resend: () => Promise<unknown> };

/** Bağlantı gönderildi: adres (yalnız formun belleğinden) + yeniden gönder (aynı gövdeyle, 429 beklemesiyle). */
function LinkSent({ sent }: { sent: SentLink }) {
  const t = useTranslations('profile.edu');
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const again = async () => {
    const result = await action.run(sent.resend);
    if (result.ok) toast.success(t('resent'));
  };
  return (
    <>
      <DurumKarti
        tone="bilgi"
        icon={MailIcon}
        title={t('emailSentTitle', { email: sent.email })}
        role="status"
      >
        {t('emailSentBody')}
      </DurumKarti>
      <p className="mt-5 flex flex-col items-start gap-2">
        <button
          type="button"
          className={buttonVariants({ variant: 'secondary' })}
          aria-disabled={action.blocked || undefined}
          onClick={() => {
            if (!action.blocked) void again();
          }}
        >
          {t('resend')}
        </button>
        <RetryAfterNote id="edu-resend-wait" left={action.wait} />
      </p>
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
    </>
  );
}

const startSchema = (birthDateNeeded: boolean) =>
  z.object({
    edu_email: filled(StartEduVerificationBody.shape.edu_email),
    birth_date: eduBirthDate(birthDateNeeded),
  });

function StartEduForm({
  birthDateNeeded,
  onSent,
}: {
  birthDateNeeded: boolean;
  onSent: (sent: SentLink) => void;
}) {
  const t = useTranslations('profile.edu');
  const tb = useTranslations('birthDate');
  const guard = useStepUpGuard();
  const { mutateAsync } = useStartEduVerification();
  const schema = useMemo(() => startSchema(birthDateNeeded), [birthDateNeeded]);
  const form = useApiForm(schema, { edu_email: '', birth_date: '' });
  // 429 hesap ya da adres başınadır (BE-264), ağ başına değil; ilk gönderim ve "yeniden gönder" aynı yoldan.
  const send = (body: { edu_email: string; birth_date?: string }) =>
    withRateLimitMessage(
      'profile.edu.rateLimited',
      guard(async () => okData(await mutateAsync({ data: body }))),
    );
  return (
    <ApiForm
      id="edu-start"
      form={form}
      labels={{
        edu_email: t('eduEmailField'),
        ...(birthDateNeeded ? { birth_date: tb('field') } : {}),
      }}
      submit={({ edu_email, birth_date }) => send(withBirthDate({ edu_email }, birth_date))}
      onSuccess={(_, { edu_email, birth_date }) =>
        onSent({
          email: edu_email,
          // Aynı gövde: hesapta doğum tarihi artık varsa Go gövdedekini yok sayar.
          resend: () => send(withBirthDate({ edu_email }, birth_date)),
        })
      }
    >
      {birthDateNeeded ? <BirthDateField required /> : null}
      <TextField
        name="edu_email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        hint={t('eduEmailHint')}
        required
      />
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
    <div role="search" className={fieldClasses.root}>
      <label htmlFor={inputId} className={fieldClasses.label}>
        {t('universitySearch')}
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="search"
          value={text}
          maxLength={listUniversitiesQueryQMax}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          className={fieldClasses.control}
        />
        <button
          type="button"
          onClick={search}
          className={cn(buttonVariants({ variant: 'secondary' }), 'min-h-13')}
        >
          {t('universitySearchSubmit')}
        </button>
      </div>
      <p role="status" className="m-0 text-sm text-muted-foreground">
        {searching ? t('universitySearching') : empty ? t('universityNoResults') : null}
      </p>
      {error ? <p role="alert">{tk(problemMessageKey(error, has))}</p> : null}
    </div>
  );
}
