'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { TextField } from '@/components/forms/fields';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { trIbanSchema } from '@/features/payees/iban';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminApproveCollectionAccount,
  adminCreateCollectionAccount,
  adminMakeDefaultCollectionAccount,
  adminRetireCollectionAccount,
} from '@/lib/api/generated/endpoints/payments/payments';
import {
  AdminApproveCollectionAccountBody,
  AdminCreateCollectionAccountBody,
  AdminMakeDefaultCollectionAccountBody,
  AdminRetireCollectionAccountBody,
} from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { bodyDigest } from '@/lib/idempotency';

import { DateTime } from '../../../components/date-time';
import { useEnumLabel } from '../../../components/use-enum-label';
import { canHint } from '../../../roles';
import { Eye, Field, WaitingNote } from '../../components/eyes';
import { IbanReveal } from '../../components/iban-reveal';
import { StepAction, StepForm } from '../../components/step-action';
import { type CollectionAccountStep, collectionAccountSteps } from '../../four-eyes';
import type { CollectionAccountView } from '../../view';

/**
 * Koro'nun tahsilat hesapları (`adminListCollectionAccounts`; 03 §5.16 `payments.collection_account.*`, §6.1; BE-041;
 * WEB-017). Varsayılan etkin hesap her yeni ödeme talimatının IBAN'ıdır: **para hedefini değiştirir**. Bu yüzden yeni
 * hesap fin A'nın yeniden doğrulamalı isteğiyle `pending_approval` açılır, oluşturandan **farklı** bir yönetici
 * yeniden doğrulamayla onaylar ya da reddeder (onay varsayılan yapmaz); varsayılan yapma ve emekliye ayırma da R ister
 * ve geri alınamaz (açık onay kutusu). Go yalnız maskeli IBAN döndürür (`iban_masked`, BE-129); onaydan önce bankayla
 * karşılaştıracak göz tam IBAN'ı gerekçeyle görür (`IbanReveal`, Q-27; her gösterme denetimde).
 */
const C = AdminCreateCollectionAccountBody.shape;
const DECIDE = AdminApproveCollectionAccountBody.shape;
const DEFAULT = AdminMakeDefaultCollectionAccountBody.shape;
const RETIRE = AdminRetireCollectionAccountBody.shape;

export function CollectionAccountList({
  accounts,
  me,
  roles,
  reauth,
}: {
  accounts: readonly CollectionAccountView[];
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.collectionAccounts');
  const label = useEnumLabel();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const canManage = canHint(roles, 'collectionAccountManage');
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {accounts.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {accounts.map((a) => {
          const hint = collectionAccountSteps(a, me);
          return (
            <CardListItem key={a.account_id}>
              <article aria-labelledby={`collection-${a.account_id}`}>
                <h2 id={`collection-${a.account_id}`}>
                  {a.label} · {a.iban_masked}
                  {a.is_default ? ` · ${t('default')}` : null}
                </h2>
                <DescriptionList>
                  <dt>{t('fields.status')}</dt>
                  <dd>
                    <Badge variant={statusBadgeVariant(a.status)}>
                      {label('admin.finance.collectionAccounts.statuses', a.status)}
                    </Badge>
                  </dd>
                  <dt>{t('fields.holder')}</dt>
                  <dd>
                    {a.holder_name} · {a.bank_name}
                  </dd>
                  <Eye label={t('fields.created')} by={a.created_by} at={a.created_at} me={me} />
                  <Eye label={t('fields.decided')} by={a.approved_by} at={a.approved_at} me={me} />
                  <Field
                    label={t('fields.retired')}
                    value={a.retired_at ? <DateTime iso={a.retired_at} /> : undefined}
                  />
                </DescriptionList>
                <IbanReveal
                  target={{ kind: 'collectionAccount', id: a.account_id }}
                  roles={roles}
                />
                {canManage ? <WaitingNote waiting={hint.waiting} /> : null}
                {canManage
                  ? hint.steps.map((step) => (
                      <CollectionStepAction
                        key={step}
                        step={step}
                        account={a}
                        reauth={reauth}
                        onDone={() => {
                          setNotice(t(`results.${step}`));
                          router.refresh();
                        }}
                      />
                    ))
                  : null}
              </article>
            </CardListItem>
          );
        })}
      </CardList>
    </>
  );
}

function CollectionStepAction({
  step,
  account: a,
  reauth,
  onDone,
}: {
  step: CollectionAccountStep;
  account: CollectionAccountView;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.collectionAccounts.steps');
  const tc = useTranslations('admin.finance.common');
  const reauthLabels = useReauthLabels(reauth);
  const id = `collection-${a.account_id}-${step}`;
  const target = { label: a.label, iban: a.iban_masked, holder: a.holder_name };
  const irreversible = step !== 'reject';
  const contract =
    step === 'makeDefault' ? DEFAULT.reauth : step === 'retire' ? RETIRE.reauth : DECIDE.reauth;
  return (
    <StepAction
      id={id}
      label={t(step)}
      intro={t(`${step}Intro`, target)}
      warning={irreversible ? { text: t(`${step}Warning`), ack: tc('ack') } : undefined}
      schema={z.object({ reauth: reauthSchema(contract, reauth) })}
      defaults={{ reauth: EMPTY_REAUTH }}
      labels={reauthLabels}
      run={async ({ reauth: proof }, keyFor) => {
        if (step === 'makeDefault') {
          const body = { reauth: proof };
          return okData(
            await adminMakeDefaultCollectionAccount(a.account_id, body, { headers: keyFor(body) }),
          );
        }
        if (step === 'retire') {
          const body = { reauth: proof };
          return okData(
            await adminRetireCollectionAccount(a.account_id, body, { headers: keyFor(body) }),
          );
        }
        const body = {
          decision: step === 'approve' ? ('approved' as const) : ('rejected' as const),
          reauth: proof,
        };
        return okData(
          await adminApproveCollectionAccount(a.account_id, body, { headers: keyFor(body) }),
        );
      }}
      onDone={onDone}
    >
      <ReauthField kind={reauth} />
    </StepAction>
  );
}

/**
 * Yeni tahsilat hesabı (yalnız fin · R). Hesap Koro'nun kendi hukuki tarafına aittir (`kind=platform`; sayfa bulur).
 * IBAN biçim + mod-97 ön denetimi, otomatik doldurma kapalı; tam değer yalnız girdide ve isteğin gövdesinde,
 * `Idempotency-Key` hesabın özetine bağlı (`bodyDigest`; kanıtsız): yanıtı kaybolan istek yinelenince Go ilk yanıtı
 * verir, 409 `payments.iban_in_use` değil (WEB-137). Başarıda form boşaltılır.
 */
const createSchema = (reauth: ReauthKind) =>
  z.object({
    label: filled(C.label),
    holder_name: C.holder_name,
    bank_name: C.bank_name,
    iban: trIbanSchema(C.iban),
    reauth: reauthSchema(C.reauth, reauth),
  });

export function CreateCollectionAccountForm({
  platformPartyId,
  reauth,
}: {
  platformPartyId?: string;
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.collectionAccounts.create');
  const router = useRouter();
  const reauthLabels = useReauthLabels(reauth);
  const [generation, setGeneration] = useState(0);
  const [created, setCreated] = useState<string>();
  const schema = useMemo(() => createSchema(reauth), [reauth]);
  return (
    <SectionCard aria-labelledby="collection-create-title">
      <h2 id="collection-create-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {created}
      </p>
      {platformPartyId ? (
        <StepForm
          key={generation}
          id="collection-create"
          submitLabel={t('submit')}
          schema={schema}
          defaults={{ label: '', holder_name: '', bank_name: '', iban: '', reauth: EMPTY_REAUTH }}
          labels={{
            label: t('label'),
            holder_name: t('holder'),
            bank_name: t('bank'),
            iban: t('iban'),
            ...reauthLabels,
          }}
          run={async ({ reauth: proof, ...values }, keyFor) => {
            const account = { ...values, legal_party_id: platformPartyId };
            const headers = keyFor(await bodyDigest(account));
            return okData(
              await adminCreateCollectionAccount({ ...account, reauth: proof }, { headers }),
            );
          }}
          onDone={() => {
            setCreated(t('created'));
            setGeneration((g) => g + 1);
            router.refresh();
          }}
        >
          <TextField name="label" hint={t('labelHint')} required />
          <TextField name="holder_name" required />
          <TextField name="bank_name" required />
          <TextField
            name="iban"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('ibanHint')}
            required
          />
          <ReauthField kind={reauth} />
        </StepForm>
      ) : (
        <p>{t('noPlatformParty')}</p>
      )}
    </SectionCard>
  );
}
