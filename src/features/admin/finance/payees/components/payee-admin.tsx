'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import type { PayeeView } from '@/features/payees/view';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreatePayee,
  adminUpdatePayee,
  adminVerifyPayee,
} from '@/lib/api/generated/endpoints/parties/parties';
import {
  AdminCreatePayeeBody,
  AdminUpdatePayeeBody,
} from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { StepAction } from '../../components/step-action';

/**
 * Alacaklı yönetimi (03 §5.13 `parties.payee.manage/verify` pad + fin; WEB-017). Alacaklı, kulüp ya da üniversite
 * adına ödeme alan hukuki taraftır (`kind=payee`; 06 H-54: tüzel kişi). Oluşturulan alacaklı taslaktır; hukuki tarafı
 * doğrulanmışsa yönetici etkinleştirir (`adminVerifyPayee`; askıya alınmış alacaklıyı yeniden etkinleştirir de).
 * Güncelleme `If-Match` ile; askıya alma hakedişleri durdurur, **kapatma alacaklıyı sona erdirir** (kayıtlar için
 * saklanır; geri alınamaz: açık onay kutusu). Hesap (IBAN) başvurusu ayrı formdadır (dört göz).
 */
const C = AdminCreatePayeeBody.shape;
const U = AdminUpdatePayeeBody.shape;
const INVOICING = C.invoicing_capability.unwrap().options;
const METHODS = C.payout_method.unwrap().options;

export function PayeeAdminActions({
  payee,
  protocolRef,
  etag,
}: {
  payee: PayeeView;
  /** Üniversite protokolü (org görünüm modelinde yok; güncelleme formunun başlangıcı). */
  protocolRef?: string;
  etag?: string;
}) {
  const t = useTranslations('admin.finance.payee');
  const tc = useTranslations('admin.finance.common');
  const router = useRouter();
  const version = useEtagVersion(etag);
  const [notice, setNotice] = useState<string>();
  const done = (message: string) => {
    setNotice(message);
    router.refresh();
  };
  const canVerify =
    payee.status === 'draft' ||
    payee.status === 'pending_verification' ||
    payee.status === 'suspended';
  const open = payee.status !== 'closed';
  return (
    <SectionCard aria-labelledby="payee-admin-title">
      <h2 id="payee-admin-title">{t('title')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <StaleNotice stale={version.stale} />
      {canVerify ? (
        <ActionButton
          confirm={t('verifyQuestion')}
          run={async () =>
            okData(await version.send((headers) => adminVerifyPayee(payee.payee_id, { headers })))
          }
          onDone={() => done(t('verified'))}
        >
          {t('verify')}
        </ActionButton>
      ) : null}
      {open ? (
        <PayeeUpdateForm
          key={version.generation}
          payee={payee}
          protocolRef={protocolRef}
          send={(body) =>
            version.send((headers) => adminUpdatePayee(payee.payee_id, body, { headers }))
          }
          onDone={() => done(t('saved'))}
        />
      ) : null}
      {payee.status === 'active' ? (
        <StepAction
          id="payee-suspend"
          destructive
          label={t('suspend')}
          intro={t('suspendIntro')}
          schema={z.object({})}
          defaults={{}}
          labels={{}}
          run={async () =>
            okData(
              await version.send((headers) =>
                adminUpdatePayee(payee.payee_id, { status: 'suspended' }, { headers }),
              ),
            )
          }
          onDone={() => done(t('suspended'))}
        />
      ) : null}
      {open ? (
        <StepAction
          id="payee-close"
          destructive
          label={t('close')}
          warning={{ text: t('closeWarning'), ack: tc('ack') }}
          schema={z.object({})}
          defaults={{}}
          labels={{}}
          run={async () =>
            okData(
              await version.send((headers) =>
                adminUpdatePayee(payee.payee_id, { status: 'closed' }, { headers }),
              ),
            )
          }
          onDone={() => done(t('closed'))}
        />
      ) : null}
    </SectionCard>
  );
}

const updateSchema = z.object({
  is_default: z.boolean(),
  invoicing_capability: U.invoicing_capability.unwrap(),
  payout_method: U.payout_method.unwrap(),
  university_protocol_ref: U.university_protocol_ref.unwrap(),
});

function PayeeUpdateForm({
  payee,
  protocolRef,
  send,
  onDone,
}: {
  payee: PayeeView;
  protocolRef?: string;
  send: (
    body: Partial<z.output<typeof updateSchema>>,
  ) => Promise<{ status: number; data: unknown; headers: Headers }>;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.payee');
  const tInvoicing = useTranslations('payees.invoicing');
  const tMethod = useTranslations('payees.payoutMethods');
  const guard = useStepUpGuard();
  const defaults = useMemo(
    () => ({
      is_default: payee.is_default,
      invoicing_capability: payee.invoicing_capability,
      // Go `iyzico` da döndürebilir; formda yalnız sözleşmenin yazılabilir değerleri.
      payout_method: payee.payout_method === 'none' ? ('none' as const) : ('bank_eft' as const),
      university_protocol_ref: protocolRef ?? '',
    }),
    [payee, protocolRef],
  );
  const form = useApiForm(updateSchema, defaults);
  return (
    <ApiForm
      id="payee-update"
      form={form}
      labels={{
        is_default: t('isDefault'),
        invoicing_capability: t('invoicing'),
        payout_method: t('payoutMethod'),
        university_protocol_ref: t('protocolRef'),
      }}
      submit={(values) =>
        guard(async () => {
          const response = await send(dirtyValues(values, form.formState.dirtyFields));
          return okData(response);
        })
      }
      onSuccess={onDone}
    >
      <CheckboxField name="is_default" hint={t('isDefaultHint')} />
      <SelectField
        name="invoicing_capability"
        options={INVOICING.map((value) => ({ value, label: tInvoicing(value) }))}
        required
      />
      <SelectField
        name="payout_method"
        options={METHODS.map((value) => ({ value, label: tMethod(value) }))}
        required
      />
      <TextField name="university_protocol_ref" hint={t('protocolRefHint')} />
      <SubmitButton>{t('save')}</SubmitButton>
    </ApiForm>
  );
}

const createSchema = z.object({
  legal_party_id: C.legal_party_id,
  invoicing_capability: C.invoicing_capability.unwrap(),
  payout_method: C.payout_method.unwrap(),
  is_default: z.boolean(),
  university_protocol_ref: blankAsUndefined(C.university_protocol_ref),
});

/** Kulübe/üniversiteye alacaklı bağlama (taslak); hukuki taraf `kind=payee` olmalı (taraf sayfasından kimliği). */
export function CreatePayeeForm({ orgId }: { orgId: string }) {
  const t = useTranslations('admin.finance.payee.create');
  const tInvoicing = useTranslations('payees.invoicing');
  const tMethod = useTranslations('payees.payoutMethods');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(createSchema, {
    legal_party_id: '',
    invoicing_capability: 'unknown',
    payout_method: 'bank_eft',
    is_default: true,
    university_protocol_ref: '',
  });
  return (
    <SectionCard aria-labelledby="payee-create-title">
      <h2 id="payee-create-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <ApiForm
        id="payee-create"
        form={form}
        labels={{
          legal_party_id: t('party'),
          invoicing_capability: t('invoicing'),
          payout_method: t('payoutMethod'),
          is_default: t('isDefault'),
          university_protocol_ref: t('protocolRef'),
        }}
        submit={(values) =>
          guard(async () => {
            const body = { ...values, org_id: orgId };
            return okData(await adminCreatePayee(body, { headers: idempotency.headers(body) }));
          })
        }
        onSuccess={(payee) => {
          idempotency.reset();
          router.push(ADMIN_PATHS.finance.payee(orgId, payee.payee_id));
        }}
      >
        <TextField
          name="legal_party_id"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          hint={t('partyHint')}
          required
        />
        <SelectField
          name="invoicing_capability"
          options={INVOICING.map((value) => ({ value, label: tInvoicing(value) }))}
          required
        />
        <SelectField
          name="payout_method"
          options={METHODS.map((value) => ({ value, label: tMethod(value) }))}
          required
        />
        <CheckboxField name="is_default" />
        <TextField name="university_protocol_ref" />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
