'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Fragment, useMemo, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  ChoiceGroup,
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useRouter } from '@/i18n/navigation';
import { createOffering, updateOffering } from '@/lib/api/generated/endpoints/catalog/catalog';
import type { OfferingDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatRateBp } from '@/lib/money';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import {
  createOfferingBody,
  INVOICE_TRIGGERS,
  newOfferingDefaults,
  OFFERING_TIMEZONE,
  offeringDefaults,
  offeringFormSchema,
  offeringPatchBody,
  SPONSOR_FLAGS,
} from '../model';

/**
 * Teklif oluşturma ve taslak düzenleme (WEB-012; 03 §5.14 `catalog.offering.create/update`: `cla` S, `uni` S·k-cs).
 * Oluşturma taslak açar (`createOffering`, `Idempotency-Key`) ve teklifin sayfasına geçer. Düzenleme yalnız taslakta
 * (`updateOffering` + `If-Match` = `getOffering` ETag'i; bayatsa 412 → "güncel hâlini yükle"). Birim fiyat KDV hariç TL
 * girilir; KDV oranı hizmetten (gösterilir), komisyon politikadan gelir: tutar hesabı yok.
 */
export type OfferingChoices = {
  services: readonly { service_id: string; name: string; default_vat_rate_bp: number }[];
  payees: readonly { payee_id: string; title: string; is_default: boolean }[];
  events: readonly { event_id: string; title: string; starts_at: string }[];
  /** Kulüp teklifi üniversite onayı isteyebilir (T-21); üniversitenin kendi teklifinde alan yok. */
  universityApproval: boolean;
};

function useOfferingLabels() {
  const t = useTranslations('offerings.form');
  return {
    service_id: t('service'),
    title: t('title'),
    description: t('description'),
    deliverables: t('deliverables'),
    unit_price_amount: t('unitPrice'),
    quantity_total: t('quantityTotal'),
    per_buyer_limit: t('perBuyerLimit'),
    event_id: t('event'),
    default_payee_id: t('payee'),
    sales_start_at: t('salesStartAt'),
    sales_end_at: t('salesEndAt'),
    fulfil_by: t('fulfilBy'),
    invoice_trigger: t('invoiceTrigger'),
    requires_university_approval: t('requiresUniversityApproval'),
    blocked_sponsor_flags: t('blockedSponsorFlags'),
  };
}

export function CreateOfferingForm({
  orgId,
  kind,
  choices,
}: {
  orgId: string;
  kind: PanelKind;
  choices: OfferingChoices;
}) {
  const t = useTranslations('offerings.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const schema = useMemo(() => offeringFormSchema(), []);
  const form = useApiForm(schema, newOfferingDefaults());
  const labels = useOfferingLabels();
  return (
    <ApiForm
      id="offering-create"
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () => {
          const body = createOfferingBody(values);
          return okData(await createOffering(orgId, body, { headers: idempotency.headers(body) }));
        })
      }
      onSuccess={(offering) =>
        router.push(orgPanelPaths(kind, orgId).offering(offering.offering_id))
      }
    >
      <OfferingFields choices={choices} />
      <SubmitButton>{t('create')}</SubmitButton>
    </ApiForm>
  );
}

export function EditOfferingForm({
  offering,
  etag,
  choices,
}: {
  offering: OfferingDTO;
  etag?: string;
  choices: OfferingChoices;
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <EditForm offering={offering} version={version} choices={choices} />
    </Fragment>
  );
}

function EditForm({
  offering,
  version,
  choices,
}: {
  offering: OfferingDTO;
  version: EtagVersion;
  choices: OfferingChoices;
}) {
  const t = useTranslations('offerings.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const schema = useMemo(() => offeringFormSchema(offering.deliverables), [offering.deliverables]);
  const initial = useMemo(() => offeringDefaults(offering), [offering]);
  const form = useApiForm(schema, initial.values);
  const labels = useOfferingLabels();
  return (
    <>
      <SavedStatus saved={saved} />
      <ApiForm
        id="offering-edit"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = offeringPatchBody(values, form.formState.dirtyFields);
            return okData(
              await version.send((headers) =>
                updateOffering(offering.offering_id, body, { headers }),
              ),
            );
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        <OfferingFields choices={choices} richDescription={!initial.plainDescription} />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </>
  );
}

function OfferingFields({
  choices,
  richDescription = false,
}: {
  choices: OfferingChoices;
  richDescription?: boolean;
}) {
  const t = useTranslations('offerings');
  const format = useFormatter();
  const timeHint = t('form.timeHint', { timeZone: OFFERING_TIMEZONE });
  return (
    <>
      <fieldset>
        <legend>{t('form.basics')}</legend>
        <SelectField
          name="service_id"
          empty={t('form.choose')}
          hint={t('form.serviceHint')}
          options={choices.services.map((s) => ({
            value: s.service_id,
            label: t('form.serviceOption', {
              name: s.name,
              vat: formatRateBp(s.default_vat_rate_bp),
            }),
          }))}
          required
        />
        <TextField name="title" required />
        <TextAreaField
          name="description"
          rows={6}
          hint={richDescription ? t('form.descriptionRichHint') : t('form.descriptionHint')}
        />
        <TextAreaField name="deliverables" rows={5} hint={t('form.deliverablesHint')} required />
      </fieldset>
      <fieldset>
        <legend>{t('form.priceAndStock')}</legend>
        <TextField
          name="unit_price_amount"
          inputMode="decimal"
          autoComplete="off"
          hint={t('form.unitPriceHint')}
          required
        />
        <TextField
          name="quantity_total"
          type="number"
          inputMode="numeric"
          hint={t('form.quantityTotalHint')}
        />
        <TextField
          name="per_buyer_limit"
          type="number"
          inputMode="numeric"
          hint={t('form.perBuyerLimitHint')}
        />
      </fieldset>
      <fieldset>
        <legend>{t('form.links')}</legend>
        <SelectField
          name="event_id"
          empty={t('form.noEvent')}
          hint={t('form.eventHint')}
          options={choices.events.map((e) => ({
            value: e.event_id,
            label: t('form.eventOption', {
              title: e.title,
              date: format.dateTime(new Date(e.starts_at), { dateStyle: 'medium' }),
            }),
          }))}
        />
        <SelectField
          name="default_payee_id"
          empty={t('form.defaultPayee')}
          hint={t('form.payeeHint')}
          options={choices.payees.map((p) => ({
            value: p.payee_id,
            label: p.is_default ? t('form.payeeDefaultOption', { title: p.title }) : p.title,
          }))}
        />
      </fieldset>
      <fieldset>
        <legend>{t('form.timing')}</legend>
        <TextField name="sales_start_at" type="datetime-local" hint={timeHint} />
        <TextField name="sales_end_at" type="datetime-local" hint={timeHint} />
        <TextField name="fulfil_by" type="datetime-local" hint={timeHint} />
      </fieldset>
      <fieldset>
        <legend>{t('form.terms')}</legend>
        <RadioGroup
          name="invoice_trigger"
          options={INVOICE_TRIGGERS.map((value) => ({
            value,
            label: t(`invoiceTriggers.${value}`),
          }))}
          required
        />
        {choices.universityApproval ? (
          <CheckboxField
            name="requires_university_approval"
            hint={t('form.requiresUniversityApprovalHint')}
          />
        ) : null}
        <ChoiceGroup
          name="blocked_sponsor_flags"
          hint={t('form.blockedSponsorFlagsHint')}
          options={SPONSOR_FLAGS.map((value) => ({ value, label: t(`sponsorFlags.${value}`) }))}
        />
      </fieldset>
    </>
  );
}
