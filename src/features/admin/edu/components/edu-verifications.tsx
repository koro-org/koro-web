'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SelectField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminDecideEduVerification,
  adminGetEduDocument,
  adminListEduVerifications,
} from '@/lib/api/generated/endpoints/identity/identity';
import type {
  AdminEduVerificationDTO,
  AdminEduVerificationList,
  AdminListEduVerificationsStatus,
} from '@/lib/api/generated/model';
import { AdminDecideEduVerificationBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Öğrenci belgesi onay kuyruğu (`adminListEduVerifications`; 03 §5.1 `identity.edu_verification.list/review`: destek +
 * pad). Başvuran yalnız adıyla görünür; belge yalnız tıklanınca ≤ 5 dk'lık imzalı adresle açılır (`adminGetEduDocument`,
 * `NO_STORE`; her açılış Go'da denetlenir, virüs taraması geçmediyse 409 `files.not_clean`). Karar: onay üniversite seçimi
 * ister ve öğrenciyi bir yıllığına doğrular; ret notu öğrenciye gösterilir. Kendi belgene karar veremezsin (Go 403).
 * Başvuranın doğum tarihi yoksa Go onayı 409 `identity.birth_date_missing` ile reddeder (BE-202; belge bekler):
 * yöneticiye öğrenci tarihini ekleyince onaylanabileceği söylenir (`errors.*` metni öğrenciye yazılmıştır).
 * Kişisel veri: ilk sayfa sunucuda önbelleksiz, devamı istemcide ham istekle.
 */
export type UniversityChoice = { value: string; label: string };

const B = AdminDecideEduVerificationBody.shape;

export function EduVerificationList({
  status,
  first,
  universities,
  canReview,
}: {
  status?: AdminListEduVerificationsStatus;
  first: AdminEduVerificationList;
  universities: readonly UniversityChoice[];
  canReview: boolean;
}) {
  const t = useTranslations('admin.edu');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<AdminEduVerificationDTO>(first, (cursor) =>
    adminListEduVerifications({ ...(status ? { status } : {}), limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((v) => (
          <CardListItem key={v.verification_id}>
            <Verification
              verification={v}
              universities={universities}
              canReview={canReview}
              onDecided={(result) => {
                setNotice(t(`decided.${result.status === 'verified' ? 'verified' : 'rejected'}`));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function Verification({
  verification: v,
  universities,
  canReview,
  onDecided,
}: {
  verification: AdminEduVerificationDTO;
  universities: readonly UniversityChoice[];
  canReview: boolean;
  onDecided: (result: AdminEduVerificationDTO) => void;
}) {
  const t = useTranslations('admin.edu');
  const tStatus = useTranslations('admin.edu.statuses');
  const format = useFormatter();
  const date = (iso: string) => (
    <time dateTime={iso}>{format.dateTime(new Date(iso), { dateStyle: 'medium' })}</time>
  );
  const titleId = `edu-${v.verification_id}`;
  const name = [v.user.first_name, v.user.last_name].filter(Boolean).join(' ') || t('noName');
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{name}</h2>
      <DescriptionList>
        <dt>{t('method')}</dt>
        <dd>{t(`methods.${v.method}`)}</dd>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(v.status)}>{tStatus(v.status)}</Badge>
        </dd>
        <dt>{t('createdAt')}</dt>
        <dd>{date(v.created_at)}</dd>
        {v.university ? (
          <>
            <dt>{t('university')}</dt>
            <dd>{v.university.name ?? t('unknownUniversity')}</dd>
          </>
        ) : null}
        {v.verified_at ? (
          <>
            <dt>{t('verifiedAt')}</dt>
            <dd>
              {date(v.verified_at)}
              {v.expires_at ? <> – {date(v.expires_at)}</> : null}
            </dd>
          </>
        ) : null}
        {v.review_note ? (
          <>
            <dt>{t('reviewNote')}</dt>
            <dd>{v.review_note}</dd>
          </>
        ) : null}
      </DescriptionList>
      <LinkRow>
        <Link href={ADMIN_PATHS.user(v.user.id)}>{t('userLink')}</Link>
      </LinkRow>
      {v.method === 'document' ? (
        <>
          <p className="text-sm text-muted-foreground">{t('accessNote')}</p>
          <ActionButton
            run={() => openSignedDownload(() => adminGetEduDocument(v.verification_id, NO_STORE))}
          >
            {t('openDocument')}
          </ActionButton>
        </>
      ) : null}
      {canReview && v.status === 'pending' ? (
        <DecisionForm verification={v} universities={universities} onDecided={onDecided} />
      ) : null}
    </article>
  );
}

const DECISIONS = B.decision.options;

const decisionSchema = z
  .object({
    decision: B.decision,
    university_id: blankAsUndefined(B.university_id),
    review_note: blankAsUndefined(B.review_note),
  })
  .superRefine((value, ctx) => {
    // Sözleşme: onay üniversite ister ("Required to approve"); erken geri bildirim, Go yine denetler.
    if (value.decision === 'verified' && !value.university_id) {
      ctx.addIssue({ code: 'custom', path: ['university_id'], message: FORM_ERROR_KEYS.required });
    }
  });

function DecisionForm({
  verification: v,
  universities,
  onDecided,
}: {
  verification: AdminEduVerificationDTO;
  universities: readonly UniversityChoice[];
  onDecided: (result: AdminEduVerificationDTO) => void;
}) {
  const t = useTranslations('admin.edu');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(decisionSchema, {
    university_id: v.university?.id ?? '',
    review_note: '',
  });
  return (
    <ApiForm
      id={`edu-decide-${v.verification_id}`}
      form={form}
      labels={{
        decision: t('decision'),
        university_id: t('universityChoice'),
        review_note: t('reviewNote'),
      }}
      submit={async (body) => {
        try {
          return await guard(async () =>
            okData(
              await adminDecideEduVerification(v.verification_id, body, {
                headers: idempotency.headers(body),
              }),
            ),
          );
        } catch (error) {
          if (error instanceof ApiError && error.code === 'identity.birth_date_missing') {
            throw new FormMessageError('admin.edu.birthDateMissing');
          }
          throw error;
        }
      }}
      onSuccess={(result) => {
        idempotency.reset();
        onDecided(result);
      }}
    >
      <RadioGroup
        name="decision"
        options={DECISIONS.map((value) => ({ value, label: t(`decisions.${value}`) }))}
        required
      />
      <SelectField
        name="university_id"
        empty={t('chooseUniversity')}
        options={universities}
        hint={t('universityHint')}
      />
      <TextAreaField name="review_note" hint={t('reviewNoteHint')} rows={3} />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
