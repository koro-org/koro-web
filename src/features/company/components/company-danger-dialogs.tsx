'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SelectField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import type { TransferCandidate } from '@/features/org/components/org-danger-forms';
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
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { DASHBOARD_PATH } from '@/lib/routes';

/**
 * Tehlikeli bölgenin onay pencereleri (koro-design `ayarlar.html` `#profil-*-devir`, `#profil-*-kapat`; WEB-114): başlık,
 * kısa metin, form (yeni sahip / kapatma gerekçesi), açık onay kutusu (eski `AcknowledgeGate`'in yerine; işaretlenmeden
 * istek gitmez) ve yeniden doğrulama kanıtı. "Vazgeç" birincilden önce ve ilk odak; Esc kapatır. `Idempotency-Key`
 * gövdeye bağlı. Devirden ve kapatmadan sonra oturumlar/üyelikler değişir: kişisel alana dönülür.
 */
const ack = z.boolean().refine((v) => v, { message: FORM_ERROR_KEYS.required });

function DangerDialog({
  trigger,
  triggerVariant,
  title,
  body,
  children,
}: {
  trigger: string;
  triggerVariant: 'secondary' | 'destructive';
  title: string;
  body: string;
  children: (cancel: ReactNode) => ReactNode;
}) {
  const t = useTranslations('company.settings.danger');
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <button type="button" className={buttonVariants({ variant: triggerVariant, size: 'sm' })}>
          {trigger}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent data-density="panel">
        <AlertDialogHeader>
          <AlertDialogTitle className="panel-baslik-2">{title}</AlertDialogTitle>
          <AlertDialogDescription className="panel-govde">{body}</AlertDialogDescription>
        </AlertDialogHeader>
        {children(
          <AlertDialogCancel className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            {t('cancel')}
          </AlertDialogCancel>,
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

const actionsClassName = 'flex flex-wrap justify-end gap-3 pt-2';
const destructive = buttonVariants({ variant: 'destructive', size: 'sm' });

export function TransferOwnershipDialog({
  orgId,
  reauth,
  candidates,
}: {
  orgId: string;
  reauth: ReauthKind;
  candidates: readonly TransferCandidate[];
}) {
  const t = useTranslations('company.settings.danger');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      new_owner_user_id: TransferOrgOwnershipBody.shape.new_owner_user_id,
      ack,
      reauth: reauthSchema(TransferOrgOwnershipBody.shape.reauth, reauth),
    }),
    { new_owner_user_id: '', ack: false, reauth: EMPTY_REAUTH },
  );
  return (
    <DangerDialog
      trigger={t('transfer')}
      triggerVariant="secondary"
      title={t('transferTitle')}
      body={t('transferBody')}
    >
      {(cancel) => (
        <ApiForm
          id="sahiplik-devri"
          form={form}
          labels={{ new_owner_user_id: t('newOwner'), ack: t('transferAck'), ...reauthLabels }}
          submit={({ ack: _ack, ...body }) =>
            guard(async () =>
              okData(
                await transferOrgOwnership(orgId, body, { headers: idempotency.headers(body) }),
              ),
            )
          }
          onSuccess={() => router.replace(DASHBOARD_PATH)}
        >
          <div className="flex flex-col gap-4">
            <SelectField
              name="new_owner_user_id"
              empty={t('chooseOwner')}
              options={candidates.map((c) => ({ value: c.userId, label: c.name }))}
              hint={candidates.length === 0 ? t('noCandidates') : t('newOwnerHint')}
              required
            />
            <CheckboxField name="ack" required />
            <ReauthField kind={reauth} />
            <div className={actionsClassName}>
              {cancel}
              <SubmitButton className={destructive}>{t('transfer')}</SubmitButton>
            </div>
          </div>
        </ApiForm>
      )}
    </DangerDialog>
  );
}

export function CloseCompanyDialog({ orgId, reauth }: { orgId: string; reauth: ReauthKind }) {
  const t = useTranslations('company.settings.danger');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      reason: CloseOrgBody.shape.reason,
      ack,
      reauth: reauthSchema(CloseOrgBody.shape.reauth, reauth),
    }),
    { reason: '', ack: false, reauth: EMPTY_REAUTH },
  );
  return (
    <DangerDialog
      trigger={t('close')}
      triggerVariant="destructive"
      title={t('closeTitle')}
      body={t('closeBody')}
    >
      {(cancel) => (
        <ApiForm
          id="sirketi-kapat"
          form={form}
          labels={{ reason: t('closeReason'), ack: t('closeAck'), ...reauthLabels }}
          submit={({ ack: _ack, ...body }) =>
            guard(async () =>
              okData(await closeOrg(orgId, body, { headers: idempotency.headers(body) })),
            )
          }
          onSuccess={() => router.replace(DASHBOARD_PATH)}
        >
          <div className="flex flex-col gap-4">
            <TextAreaField name="reason" rows={3} required />
            <CheckboxField name="ack" required />
            <ReauthField kind={reauth} />
            <div className={actionsClassName}>
              {cancel}
              <SubmitButton className={destructive}>{t('close')}</SubmitButton>
            </div>
          </div>
        </ApiForm>
      )}
    </DangerDialog>
  );
}
