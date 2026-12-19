'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { DEFAULT_EVENT_TIMEZONE, zonedTime } from '@/features/events-manage/event-form-model';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminCloseCommercePolicy,
  adminCreateCommercePolicy,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import type { CommercePolicyDTO } from '@/lib/api/generated/model';
import {
  AdminCloseCommercePolicyBody,
  AdminCreateCommercePolicyBody,
} from '@/lib/api/generated/zod/catalog/catalog.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatMoney, formatRateBp, moneyInputSchema } from '@/lib/money';

import { ToggleSection } from '../../components/toggle-section';
import { useEnumLabel } from '../../components/use-enum-label';

/**
 * Ticaret politikaları (03 §5.14 `catalog.policy.list/manage`: pad + finans · R; WEB-015). Politika **değişmez**:
 * değişiklik "kapat + yeni satır"dır; aynı kapsamın dönemleri çakışamaz (409 `catalog.policy_overlap`), geçmişte
 * başlayamaz. Siparişler o an geçerli politikayı satırlarına kopyalar; her değişiklik bütün platform ve finans
 * yöneticilerine bildirilir. **Tutar hesabı yok:** komisyon oranı baz puan tamsayısı olarak girilir ve gösterilir
 * (`formatRateBp`), alt/üst tutar TL metninden kuruşa basamak işlemiyle (`moneyInputSchema`), gösterim `formatMoney`.
 * Zamanlar Türkiye saatiyle girilir. Oluşturma ve kapatma yeniden doğrulama kanıtı ve `Idempotency-Key` ister.
 */
const C = AdminCreateCommercePolicyBody.shape;
const X = AdminCloseCommercePolicyBody.shape;
const TZ = DEFAULT_EVENT_TIMEZONE;

const int = <T extends z.ZodType<number, number>>(schema: T) =>
  blankAsUndefined(z.coerce.number().pipe(schema).optional());
const money = <T extends z.ZodType<number, number>>(schema: T) =>
  blankAsUndefined(moneyInputSchema(schema).optional());

export function PolicyList({
  policies,
  reauth,
  canManage,
}: {
  policies: readonly CommercePolicyDTO[];
  reauth: ReauthKind;
  canManage: boolean;
}) {
  const t = useTranslations('admin.policies');
  const label = useEnumLabel();
  const format = useFormatter();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {policies.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {policies.map((p) => (
          <CardListItem key={p.policy_id}>
            <article aria-labelledby={`policy-${p.policy_id}`}>
              <h2 id={`policy-${p.policy_id}`}>
                {label('admin.policies.scopes', p.scope)} · {t('model', { code: p.model_code })}
              </h2>
              <DescriptionList>
                {p.scope_id ? (
                  <>
                    <dt>{t('scopeId')}</dt>
                    <dd>
                      <code>{p.scope_id}</code>
                    </dd>
                  </>
                ) : null}
                <dt>{t('commission')}</dt>
                <dd>
                  {formatRateBp(p.commission_rate_bp)} ·{' '}
                  {label('admin.policies.bases', p.commission_basis)} ·{' '}
                  {label('admin.policies.payers', p.commission_payer)}
                  {p.commission_min_amount !== undefined
                    ? ` · ${t('min', { amount: formatMoney(p.commission_min_amount) })}`
                    : null}
                  {p.commission_max_amount !== undefined
                    ? ` · ${t('max', { amount: formatMoney(p.commission_max_amount) })}`
                    : null}
                </dd>
                <dt>{t('commissionVat')}</dt>
                <dd>{formatRateBp(p.commission_vat_rate_bp)}</dd>
                <dt>{t('collection')}</dt>
                <dd>
                  {label('admin.policies.collectionMethods', p.collection_method)} ·{' '}
                  {label('admin.policies.invoiceAutomation', p.invoice_automation)}
                </dd>
                <dt>{t('windows')}</dt>
                <dd>
                  {t('windowDays', {
                    dispute: p.dispute_window_days,
                    hold: p.payout_hold_days,
                  })}
                </dd>
                <dt>{t('validity')}</dt>
                <dd>
                  {date(p.valid_from)} – {p.valid_to ? date(p.valid_to) : t('open')}
                </dd>
                {p.notes ? (
                  <>
                    <dt>{t('notes')}</dt>
                    <dd>{p.notes}</dd>
                  </>
                ) : null}
              </DescriptionList>
              {canManage && !p.valid_to ? (
                <ToggleSection label={t('close')} destructive>
                  {(close) => (
                    <ClosePolicyForm
                      policyId={p.policy_id}
                      reauth={reauth}
                      onCancel={close}
                      onDone={() => {
                        setNotice(t('closed'));
                        close();
                        router.refresh();
                      }}
                    />
                  )}
                </ToggleSection>
              ) : null}
            </article>
          </CardListItem>
        ))}
      </CardList>
    </>
  );
}

function ClosePolicyForm({
  policyId,
  reauth,
  onCancel,
  onDone,
}: {
  policyId: string;
  reauth: ReauthKind;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.policies');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({ valid_to: zonedTime(TZ, false), reauth: reauthSchema(X.reauth, reauth) }),
    { valid_to: '', reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id={`policy-close-${policyId}`}
      form={form}
      labels={{ valid_to: t('validTo'), ...reauthLabels }}
      submit={(body) =>
        guard(async () =>
          okData(
            await adminCloseCommercePolicy(policyId, body, { headers: idempotency.headers(body) }),
          ),
        )
      }
      onSuccess={() => {
        idempotency.reset();
        onDone();
      }}
    >
      <TextField name="valid_to" type="datetime-local" hint={t('closeHint')} />
      <ReauthField kind={reauth} />
      <SubmitButton destructive>{t('close')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

const createSchema = (reauth: ReauthKind) =>
  z
    .object({
      scope: C.scope,
      scope_id: blankAsUndefined(C.scope_id),
      model_code: C.model_code,
      commission_rate_bp: z.coerce.number().pipe(C.commission_rate_bp.unwrap()),
      commission_basis: blankAsUndefined(C.commission_basis),
      commission_payer: blankAsUndefined(C.commission_payer),
      commission_vat_rate_bp: int(C.commission_vat_rate_bp.unwrap()),
      commission_min_amount: money(C.commission_min_amount.unwrap()),
      commission_max_amount: money(C.commission_max_amount.unwrap()),
      collection_method: blankAsUndefined(C.collection_method),
      invoice_automation: blankAsUndefined(C.invoice_automation),
      dispute_window_days: int(C.dispute_window_days.unwrap()),
      payout_hold_days: int(C.payout_hold_days.unwrap()),
      valid_from: zonedTime(TZ, false),
      valid_to: zonedTime(TZ, false),
      notes: blankAsUndefined(C.notes),
      reauth: reauthSchema(C.reauth, reauth),
    })
    .superRefine((value, ctx) => {
      // Sözleşme: `scope_id` varsayılan kapsam dışında zorunlu ("not for default"); Go yine denetler.
      if ((value.scope === 'default') !== (value.scope_id === undefined)) {
        ctx.addIssue({
          code: 'custom',
          path: ['scope_id'],
          message: value.scope === 'default' ? FORM_ERROR_KEYS.invalid : FORM_ERROR_KEYS.required,
        });
      }
    });

/** Seçeneksiz bırakılan alanda Go'nun varsayılanı geçerli (sözleşmedeki "… when omitted"). */
function useOptions(namespace: string, values: readonly string[]) {
  const label = useEnumLabel();
  return values.map((value) => ({ value, label: label(namespace, value) }));
}

export function CreatePolicyForm({ reauth }: { reauth: ReauthKind }) {
  const t = useTranslations('admin.policies.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const [created, setCreated] = useState(false);
  const form = useApiForm(createSchema(reauth), {
    scope_id: '',
    commission_rate_bp: '',
    commission_basis: '',
    commission_payer: '',
    commission_vat_rate_bp: '',
    commission_min_amount: '',
    commission_max_amount: '',
    collection_method: '',
    invoice_automation: '',
    dispute_window_days: '',
    payout_hold_days: '',
    valid_from: '',
    valid_to: '',
    notes: '',
    reauth: EMPTY_REAUTH,
  });
  const scopes = useOptions('admin.policies.scopes', C.scope.options);
  const models = useOptions('admin.policies.models', C.model_code.options);
  const bases = useOptions('admin.policies.bases', C.commission_basis.unwrap().options);
  const payers = useOptions('admin.policies.payers', C.commission_payer.unwrap().options);
  const methods = useOptions(
    'admin.policies.collectionMethods',
    C.collection_method.unwrap().options,
  );
  const automation = useOptions(
    'admin.policies.invoiceAutomation',
    C.invoice_automation.unwrap().options,
  );
  return (
    <SectionCard aria-labelledby="admin-create-policy-title">
      <h2 id="admin-create-policy-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created') : null}
      </p>
      <ApiForm
        id="admin-create-policy"
        form={form}
        labels={{
          scope: t('scope'),
          scope_id: t('scopeId'),
          model_code: t('model'),
          commission_rate_bp: t('rate'),
          commission_basis: t('basis'),
          commission_payer: t('payer'),
          commission_vat_rate_bp: t('vatRate'),
          commission_min_amount: t('minAmount'),
          commission_max_amount: t('maxAmount'),
          collection_method: t('collection'),
          invoice_automation: t('invoiceAutomation'),
          dispute_window_days: t('disputeDays'),
          payout_hold_days: t('holdDays'),
          valid_from: t('validFrom'),
          valid_to: t('validTo'),
          notes: t('notes'),
          ...reauthLabels,
        }}
        submit={(values) =>
          // Boş alanlar `undefined`: JSON'a girmez, Go'nun varsayılanı geçerli.
          guard(async () =>
            okData(
              await adminCreateCommercePolicy(values, { headers: idempotency.headers(values) }),
            ),
          )
        }
        onSuccess={() => {
          idempotency.reset();
          setCreated(true);
          form.reset();
          router.refresh();
        }}
      >
        <RadioGroup name="scope" options={scopes} required />
        <TextField name="scope_id" hint={t('scopeIdHint')} spellCheck={false} />
        <RadioGroup name="model_code" options={models} required />
        <TextField name="commission_rate_bp" inputMode="numeric" hint={t('rateHint')} required />
        <SelectField name="commission_basis" empty={t('goDefault')} options={bases} />
        <SelectField name="commission_payer" empty={t('goDefault')} options={payers} />
        <TextField name="commission_vat_rate_bp" inputMode="numeric" hint={t('vatRateHint')} />
        <TextField name="commission_min_amount" inputMode="decimal" hint={t('amountHint')} />
        <TextField name="commission_max_amount" inputMode="decimal" hint={t('amountHint')} />
        <SelectField name="collection_method" empty={t('goDefault')} options={methods} />
        <SelectField name="invoice_automation" empty={t('goDefault')} options={automation} />
        <TextField name="dispute_window_days" inputMode="numeric" hint={t('disputeDaysHint')} />
        <TextField name="payout_hold_days" inputMode="numeric" hint={t('holdDaysHint')} />
        <TextField name="valid_from" type="datetime-local" hint={t('validFromHint')} />
        <TextField name="valid_to" type="datetime-local" />
        <TextAreaField name="notes" rows={3} />
        <ReauthField kind={reauth} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
