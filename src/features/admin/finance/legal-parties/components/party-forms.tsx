'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreateLegalParty,
  adminUpdateLegalParty,
} from '@/lib/api/generated/endpoints/parties/parties';
import type { LegalPartyDTO } from '@/lib/api/generated/model';
import {
  AdminCreateLegalPartyBody,
  AdminUpdateLegalPartyBody,
} from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion } from '@/lib/forms/use-etag';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Alacaklı ve Koro hukuki tarafı (03 §5.13 `parties.legal_party.create/update` pad + fin; WEB-017).
 *
 * - Oluşturma: tür `payee` (vakıf, üniversite, dernek, kurum: alacaklının hukuki yüzü) ya da `platform` (Koro'nun tek
 *   tarafı). MVP'de alacaklı tüzel kişidir (06 H-54): **gerçek kişi ve şahıs şirketi seçenekleri sunulmaz**, TCKN hiç
 *   istenmez (Go zaten 422 `parties.natural_person_payee` döner). Alıcı şirketin tarafını şirket kendisi oluşturur.
 * - Güncelleme `If-Match` ile (`useEtagVersion`, 412 → güncel hâlini yükle); yalnız değişen alanlar gider, boş metin
 *   alanı temizler (sözleşme). Doğrulanmış tarafta değişiklik yeniden doğrulamaya düşürür (Go). Adres bütün olarak
 *   değişir.
 */
const C = AdminCreateLegalPartyBody.shape;
const CA = C.address.unwrap().shape;
const U = AdminUpdateLegalPartyBody.shape;
const UA = U.address.unwrap().shape;
const KINDS = C.kind.options;
const LEGAL_TYPES = C.legal_type.options.filter((v) => v !== 'individual' && v !== 'sole_prop');
const VAT_STATUSES = C.vat_status.unwrap().options;

const ADDRESS_KEYS = ['line1', 'district', 'city', 'postal_code', 'country'] as const;
type AddressInput = Partial<Record<(typeof ADDRESS_KEYS)[number], string>>;

/** Adres ya hiç yok ya da satır + şehir dolu (sözleşme: `line1`, `city` zorunlu). */
function addressSchema(shape: typeof CA | typeof UA) {
  return z
    .object({
      line1: blankAsUndefined(shape.line1.optional()),
      district: blankAsUndefined(shape.district),
      city: blankAsUndefined(shape.city.optional()),
      postal_code: blankAsUndefined(shape.postal_code),
      country: blankAsUndefined(shape.country),
    })
    .superRefine((a, ctx) => {
      const any = ADDRESS_KEYS.some((k) => a[k] !== undefined);
      for (const k of ['line1', 'city'] as const) {
        if (any && !a[k])
          ctx.addIssue({ code: 'custom', path: [k], message: FORM_ERROR_KEYS.required });
      }
    });
}

function addressBody(a: AddressInput) {
  if (!a.line1 || !a.city) return undefined;
  return {
    line1: a.line1,
    city: a.city,
    ...(a.district ? { district: a.district } : {}),
    ...(a.postal_code ? { postal_code: a.postal_code } : {}),
    ...(a.country ? { country: a.country } : {}),
  };
}

const EMPTY_ADDRESS = { line1: '', district: '', city: '', postal_code: '', country: '' };

function usePartyLabels() {
  const t = useTranslations('purchases.parties');
  const ta = useTranslations('admin.finance.legalParties.form');
  return {
    kind: ta('kind'),
    legal_type: t('legalType'),
    title: t('title'),
    tax_office: t('taxOffice'),
    tax_no: t('taxNo'),
    mersis_no: t('mersisNo'),
    vat_status: ta('vatStatus'),
    email: t('email'),
    phone: t('phone'),
    e_invoice_alias: ta('eInvoiceAlias'),
    org_id: ta('orgId'),
    'address.line1': t('line1'),
    'address.district': t('district'),
    'address.city': t('city'),
    'address.postal_code': t('postalCode'),
    'address.country': t('country'),
  };
}

function PartyFields({ creating }: { creating: boolean }) {
  const t = useTranslations('purchases.parties');
  const ta = useTranslations('admin.finance.legalParties.form');
  const tType = useTranslations('legalParties.legalTypes');
  const tVat = useTranslations('legalParties.vatStatuses');
  return (
    <>
      <SelectField
        name="legal_type"
        options={LEGAL_TYPES.map((value) => ({ value, label: tType(value) }))}
        hint={ta('legalTypeHint')}
        required
      />
      <TextField
        name="title"
        autoComplete="organization"
        hint={t('titleHint')}
        required={creating}
      />
      <TextField
        name="tax_no"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        hint={ta('taxNoHint')}
      />
      <TextField name="tax_office" />
      <TextField
        name="mersis_no"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        hint={t('mersisHint')}
      />
      <SelectField
        name="vat_status"
        options={VAT_STATUSES.map((value) => ({ value, label: tVat(value) }))}
      />
      <TextField name="email" type="email" autoComplete="off" spellCheck={false} />
      <TextField name="phone" type="tel" autoComplete="off" />
      <TextField name="e_invoice_alias" autoComplete="off" spellCheck={false} />
      <fieldset>
        <legend>{t('address')}</legend>
        <p>{ta('addressHint')}</p>
        <TextField name="address.line1" autoComplete="off" />
        <TextField name="address.district" autoComplete="off" />
        <TextField name="address.city" autoComplete="off" />
        <TextField name="address.postal_code" inputMode="numeric" autoComplete="off" />
        <TextField name="address.country" autoComplete="off" hint={t('countryHint')} />
      </fieldset>
    </>
  );
}

const createSchema = z.object({
  kind: C.kind,
  legal_type: C.legal_type,
  title: filled(C.title),
  tax_no: blankAsUndefined(C.tax_no),
  tax_office: blankAsUndefined(C.tax_office),
  mersis_no: blankAsUndefined(C.mersis_no),
  vat_status: blankAsUndefined(C.vat_status),
  email: blankAsUndefined(C.email),
  phone: blankAsUndefined(C.phone),
  e_invoice_alias: blankAsUndefined(C.e_invoice_alias),
  org_id: blankAsUndefined(C.org_id),
  address: addressSchema(CA),
});

export function CreatePartyForm() {
  const t = useTranslations('admin.finance.legalParties.form');
  const tKind = useTranslations('legalParties.kinds');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const labels = usePartyLabels();
  const form = useApiForm(createSchema, {
    kind: 'payee',
    legal_type: 'foundation',
    title: '',
    tax_no: '',
    tax_office: '',
    mersis_no: '',
    vat_status: 'unknown',
    email: '',
    phone: '',
    e_invoice_alias: '',
    org_id: '',
    address: EMPTY_ADDRESS,
  });
  return (
    <ApiForm
      id="party-create"
      form={form}
      labels={labels}
      submit={({ address, ...values }) =>
        guard(async () => {
          // Boş isteğe bağlı alanlar `undefined`: gövdeye (JSON) girmez.
          const body = { ...values, address: addressBody(address) };
          return okData(await adminCreateLegalParty(body, { headers: idempotency.headers(body) }));
        })
      }
      onSuccess={(party) => {
        idempotency.reset();
        router.push(ADMIN_PATHS.finance.legalParty(party.party_id));
      }}
    >
      <RadioGroup
        name="kind"
        options={KINDS.map((value) => ({
          value,
          label: tKind(value),
          description: t(`kindHints.${value}`),
        }))}
        required
      />
      <PartyFields creating />
      <TextField name="org_id" autoComplete="off" spellCheck={false} hint={t('orgIdHint')} />
      <SubmitButton>{t('create')}</SubmitButton>
    </ApiForm>
  );
}

const updateSchema = z.object({
  legal_type: U.legal_type.unwrap(),
  title: U.title.unwrap(),
  tax_no: U.tax_no.unwrap(),
  tax_office: U.tax_office.unwrap(),
  mersis_no: U.mersis_no.unwrap(),
  vat_status: U.vat_status.unwrap(),
  email: U.email.unwrap(),
  phone: U.phone.unwrap(),
  e_invoice_alias: U.e_invoice_alias.unwrap(),
  address: addressSchema(UA),
});

export function UpdatePartyForm({
  party: p,
  version,
}: {
  party: LegalPartyDTO;
  version: EtagVersion;
}) {
  const t = useTranslations('admin.finance.legalParties.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const labels = usePartyLabels();
  const defaults = useMemo(
    () => ({
      legal_type: p.legal_type,
      title: p.title,
      tax_no: p.tax_no ?? '',
      tax_office: p.tax_office ?? '',
      mersis_no: p.mersis_no ?? '',
      vat_status: p.vat_status,
      email: p.email ?? '',
      phone: p.phone ?? '',
      e_invoice_alias: p.e_invoice_alias ?? '',
      address: {
        line1: p.address?.line1 ?? '',
        district: p.address?.district ?? '',
        city: p.address?.city ?? '',
        postal_code: p.address?.postal_code ?? '',
        country: p.address?.country ?? '',
      },
    }),
    [p],
  );
  const form = useApiForm(updateSchema, defaults);
  return (
    <SectionCard aria-labelledby="party-update-title">
      <h2 id="party-update-title">{t('updateTitle')}</h2>
      <p>{t('updateIntro')}</p>
      <StaleNotice stale={version.stale} />
      <ApiForm
        id="party-update"
        form={form}
        labels={labels}
        submit={({ address, ...values }) =>
          guard(async () => {
            const dirty = form.formState.dirtyFields;
            const body = {
              ...dirtyValues(values, dirty),
              ...(dirty.address ? { address: addressBody(address) } : {}),
            };
            return okData(
              await version.send((headers) => adminUpdateLegalParty(p.party_id, body, { headers })),
            );
          })
        }
        onSuccess={() => router.refresh()}
      >
        <PartyFields creating={false} />
        <SavedStatus saved={form.formState.isSubmitSuccessful} />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
