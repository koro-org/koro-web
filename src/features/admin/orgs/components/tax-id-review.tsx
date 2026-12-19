'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import type { ReauthKind } from '@/features/security/reauth';
import {
  adminApproveTaxIdChange,
  adminRejectTaxIdChange,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import {
  AdminApproveTaxIdChangeBody,
  adminApproveTaxIdChangeBodyNoteMax,
  AdminRejectTaxIdChangeBody,
  adminRejectTaxIdChangeBodyReasonMax,
  adminRejectTaxIdChangeBodyReasonMin,
} from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { ReasonReauthForm } from '../../components/reason-reauth-form';
import { ToggleSection } from '../../components/toggle-section';
import { explainTaxIdDecision } from '../tax-id-review';

/**
 * Vergi kimliği incelemesinin kararı (BE-206, BE-208; WEB-091), yalnız platform yöneticisi ipucunda ve şirkette karar
 * bekleyen yeni kimlik varken (`company.tax_id_review_requested_at`). İki uç da org'un ETag'ini ister (`If-Match`:
 * yönetici okuduğundan yeni bir kimliği görmeden karar veremez; 412 → `StaleNotice` + "kimlik sen bakarken değişti").
 *
 * - Onay (`adminApproveTaxIdChange`, `{ note? }`): yalnız inceleme kapanır; durum ve doğrulama aynı.
 * - Ret (`adminRejectTaxIdChange`, `{ reason, reauth }`; `ReasonReauthForm`): şirket askıya alınır, gerekçe şirkete
 *   gösterilir (BE-208) → uyarı ve alan yardımı "kişisel veri yazma" der.
 *
 * Taraf (şirketin üyesi) ise düğme yok, neden yazar (`party`; ipucu, karar Go'da: 403 aynı metinle). Gönderimler
 * `Idempotency-Key` taşır (aynı gövde = aynı anahtar).
 */
export function TaxIdReviewDecision({
  orgId,
  requestedAt,
  party,
  etag,
  reauth,
  onDone,
}: {
  orgId: string;
  requestedAt: string;
  party: boolean;
  /** `getOrg`'un ETag'i (sayfa `fetchMineVersioned` ile okur). */
  etag?: string;
  reauth: ReauthKind;
  onDone: (outcome: 'taxIdApproved' | 'taxIdRejected') => void;
}) {
  const t = useTranslations('admin.orgs.actions.taxIdReview');
  const format = useFormatter();
  const version = useEtagVersion(etag);
  return (
    <SectionCard aria-labelledby="admin-org-tax-review-title">
      <h3 id="admin-org-tax-review-title">{t('title')}</h3>
      <p>
        {t('intro', {
          date: format.dateTime(new Date(requestedAt), { dateStyle: 'medium', timeStyle: 'short' }),
        })}
      </p>
      {party ? (
        <Notice role="note">{t('party')}</Notice>
      ) : (
        <div key={version.generation} className="flex flex-col gap-3">
          <StaleNotice stale={version.stale} />
          <ToggleSection label={t('approve')}>
            {(close) => (
              <ApproveForm
                orgId={orgId}
                version={version}
                onCancel={close}
                onDone={() => onDone('taxIdApproved')}
              />
            )}
          </ToggleSection>
          <ToggleSection label={t('reject')} destructive>
            {(close) => (
              <div className="flex flex-col gap-3">
                <Notice variant="warning">{t('rejectWarning')}</Notice>
                <ReasonReauthForm
                  id="admin-org-tax-reject"
                  destructive
                  contract={AdminRejectTaxIdChangeBody}
                  reauth={reauth}
                  reasonLabel={t('reason')}
                  reasonHint={t('reasonHint', {
                    min: adminRejectTaxIdChangeBodyReasonMin,
                    max: adminRejectTaxIdChangeBodyReasonMax,
                  })}
                  submitLabel={t('reject')}
                  run={(body, headers) =>
                    explainTaxIdDecision(async () =>
                      okData(
                        await version.send((ifMatch) =>
                          adminRejectTaxIdChange(orgId, body, {
                            headers: { ...headers, ...ifMatch },
                          }),
                        ),
                      ),
                    )
                  }
                  onDone={() => onDone('taxIdRejected')}
                />
                <button
                  type="button"
                  onClick={close}
                  className={buttonVariants({ variant: 'outline', className: 'self-start' })}
                >
                  {t('cancel')}
                </button>
              </div>
            )}
          </ToggleSection>
        </div>
      )}
    </SectionCard>
  );
}

const approveSchema = z.object({ note: blankAsUndefined(AdminApproveTaxIdChangeBody.shape.note) });

function ApproveForm({
  orgId,
  version,
  onCancel,
  onDone,
}: {
  orgId: string;
  version: EtagVersion;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.orgs.actions.taxIdReview');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(approveSchema, { note: '' });
  return (
    <ApiForm
      id="admin-org-tax-approve"
      form={form}
      labels={{ note: t('note') }}
      submit={(body) =>
        guard(() =>
          explainTaxIdDecision(async () =>
            okData(
              await version.send((ifMatch) =>
                adminApproveTaxIdChange(orgId, body, {
                  headers: { ...idempotency.headers(body), ...ifMatch },
                }),
              ),
            ),
          ),
        )
      }
      onSuccess={() => {
        idempotency.reset();
        onDone();
      }}
    >
      <p>{t('approveIntro')}</p>
      <TextAreaField
        name="note"
        hint={t('noteHint', { max: adminApproveTaxIdChangeBodyNoteMax })}
        rows={2}
      />
      <SubmitButton>{t('approveSubmit')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}
