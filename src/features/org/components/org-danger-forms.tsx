'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { closeOrg, transferOrgOwnership } from '@/lib/api/generated/endpoints/orgs/orgs';
import { CloseOrgBody, TransferOrgOwnershipBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { DASHBOARD_PATH } from '@/lib/routes';

/**
 * Org'un geri dönüşü zor işlemleri (03 §5.2 `orgs.org.close`, `orgs.ownership.transfer`: S·k-own·R; WEB-010). İkisi de
 * aynı istekte yeniden doğrulama kanıtı ister (parola ya da TOTP; `features/security/reauth.tsx`) ve Go'da yalnız
 * şirket sahibi ile platform yöneticisine açıktır; hangi panelde gösterileceğine `OrgDangerZone` karar verir (ipucu).
 * Devirden sonra iki kullanıcının oturumu kapanır, kapanışta bütün üyelikler biter: başarıda kişisel alana dönülür.
 */
export function CloseOrgForm({
  orgId,
  reauth,
  doneHref = DASHBOARD_PATH,
  reasonHint,
  onSubmittingChange,
}: {
  orgId: string;
  reauth: ReauthKind;
  /** Kapanıştan sonra gidilecek yol (org paneli: kişisel alan; yönetim paneli: org listesi). */
  doneHref?: string;
  /** Başvuru reddinde gerekçenin kime iletileceği. */
  reasonHint?: string;
  /** Form dışındaki onay kutusunu ve vazgeçme düğmesini de kilitlemek için. */
  onSubmittingChange?: (submitting: boolean) => void;
}) {
  const t = useTranslations('org.danger');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      reason: CloseOrgBody.shape.reason,
      reauth: reauthSchema(CloseOrgBody.shape.reauth, reauth),
    }),
    { reason: '', reauth: EMPTY_REAUTH },
  );
  const submitting = form.formState.isSubmitting;
  useEffect(() => {
    onSubmittingChange?.(submitting);
  }, [onSubmittingChange, submitting]);
  return (
    <SectionCard aria-labelledby="org-close-title">
      <h2 id="org-close-title">{t('closeTitle')}</h2>
      <p>{t('closeIntro')}</p>
      <ApiForm
        id="org-close"
        form={form}
        labels={{ reason: t('closeReason'), ...reauthLabels }}
        submit={(body) =>
          guard(async () =>
            okData(await closeOrg(orgId, body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={() => router.replace(doneHref)}
      >
        <TextAreaField name="reason" rows={3} hint={reasonHint} required />
        <ReauthField kind={reauth} />
        <SubmitButton destructive>{t('closeSubmit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

/** Devir adayları: org'un etkin `company_admin`'leri (panel üye listesinden verir; Go yine denetler). */
export type TransferCandidate = { userId: string; name: string };

export function OwnershipTransferForm({
  orgId,
  reauth,
  candidates,
}: {
  orgId: string;
  reauth: ReauthKind;
  candidates: readonly TransferCandidate[];
}) {
  const t = useTranslations('org.danger');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      new_owner_user_id: TransferOrgOwnershipBody.shape.new_owner_user_id,
      reauth: reauthSchema(TransferOrgOwnershipBody.shape.reauth, reauth),
    }),
    { new_owner_user_id: '', reauth: EMPTY_REAUTH },
  );
  return (
    <SectionCard aria-labelledby="org-transfer-title">
      <h2 id="org-transfer-title">{t('transferTitle')}</h2>
      <p>{t('transferIntro')}</p>
      {candidates.length === 0 ? <p>{t('noCandidates')}</p> : null}
      <ApiForm
        id="org-transfer"
        form={form}
        labels={{ new_owner_user_id: t('newOwner'), ...reauthLabels }}
        submit={(body) =>
          guard(async () =>
            okData(await transferOrgOwnership(orgId, body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={() => router.replace(DASHBOARD_PATH)}
      >
        <SelectField
          name="new_owner_user_id"
          empty={t('chooseOwner')}
          options={candidates.map((c) => ({ value: c.userId, label: c.name }))}
          hint={t('newOwnerHint')}
          required
        />
        <ReauthField kind={reauth} />
        <SubmitButton>{t('transferSubmit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
