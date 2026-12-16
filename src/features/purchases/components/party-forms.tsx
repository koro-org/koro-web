'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { YanPanel } from '@/components/koro/panel/yan-panel';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { SheetClose, SheetTrigger } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import {
  createBuyerLegalParty,
  updateLegalParty,
} from '@/lib/api/generated/endpoints/parties/parties';
import type { LegalPartyDTO } from '@/lib/api/generated/model';
import {
  CreateBuyerLegalPartyBody,
  UpdateLegalPartyBody,
} from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Şirketin fatura bilgisi (alıcı yasal tarafı; WEB-013, 03 k22): yalnız şirket yöneticisi oluşturur/günceller, finans
 * doğrular. Vergi numarası (VKN) ve MERSİS Go'dan **maskeli** gelir: forma ön dolu konmaz, geri gönderilmez; yalnız
 * kullanıcı yeni değer yazarsa gider (boş = değişmez). Doğrulanmış tarafta değişiklik doğrulamayı yeniden başlatır
 * (Go); siparişler kendi anlık görüntüsünü korur. TCKN hiç istenmez ve gösterilmez (bireysel alıcı yok).
 */
const C = CreateBuyerLegalPartyBody.shape;
const CA = C.address.shape;
const LEGAL_TYPES = C.legal_type.options;

const createSchema = z.object({
  legal_type: C.legal_type,
  title: filled(C.title),
  tax_office: filled(C.tax_office),
  tax_no: filled(C.tax_no),
  mersis_no: blankAsUndefined(C.mersis_no),
  email: filled(C.email),
  phone: blankAsUndefined(C.phone),
  address: z.object({
    line1: filled(CA.line1),
    district: blankAsUndefined(CA.district),
    city: filled(CA.city),
    postal_code: blankAsUndefined(CA.postal_code),
    country: blankAsUndefined(CA.country),
  }),
});

const U = UpdateLegalPartyBody.shape;
const UA = U.address.unwrap().shape;

const updateSchema = z.object({
  legal_type: U.legal_type,
  title: U.title,
  tax_office: U.tax_office,
  tax_no: blankAsUndefined(U.tax_no),
  mersis_no: blankAsUndefined(U.mersis_no),
  email: U.email,
  phone: U.phone,
  address: z.object({
    line1: filled(UA.line1),
    district: blankAsUndefined(UA.district),
    city: filled(UA.city),
    postal_code: blankAsUndefined(UA.postal_code),
    country: blankAsUndefined(UA.country),
  }),
});

const EMPTY_ADDRESS = { line1: '', district: '', city: '', postal_code: '', country: '' };

function usePartyLabels() {
  const t = useTranslations('purchases.parties');
  return {
    legal_type: t('legalType'),
    title: t('title'),
    tax_office: t('taxOffice'),
    tax_no: t('taxNo'),
    mersis_no: t('mersisNo'),
    email: t('email'),
    phone: t('phone'),
    'address.line1': t('line1'),
    'address.district': t('district'),
    'address.city': t('city'),
    'address.postal_code': t('postalCode'),
    'address.country': t('country'),
  };
}

/** Ortak alanlar. Düzenlemede (`current`) zorunlu işaretleri yalnız adres satırı/şehirde; VKN/MERSİS boş başlar. */
function PartyFields({ current }: { current?: Pick<LegalPartyDTO, 'tax_no' | 'mersis_no'> }) {
  const t = useTranslations('purchases.parties');
  const tType = useTranslations('legalParties.legalTypes');
  const editing = current !== undefined;
  return (
    <>
      <SelectField
        name="legal_type"
        options={LEGAL_TYPES.map((value) => ({ value, label: tType(value) }))}
        required
      />
      <TextField
        name="title"
        autoComplete="organization"
        hint={t('titleHint')}
        required={!editing}
      />
      <TextField name="tax_office" required={!editing} />
      <TextField
        name="tax_no"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        hint={editing ? t('keepHint', { current: current.tax_no ?? t('notSet') }) : t('taxNoHint')}
        required={!editing}
      />
      <TextField
        name="mersis_no"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        hint={
          editing ? t('keepHint', { current: current.mersis_no ?? t('notSet') }) : t('mersisHint')
        }
      />
      <TextField
        name="email"
        type="email"
        autoComplete="off"
        spellCheck={false}
        hint={t('emailHint')}
        required={!editing}
      />
      <TextField name="phone" type="tel" autoComplete="off" hint={t('phoneHint')} />
      <fieldset>
        <legend>{t('address')}</legend>
        <TextField name="address.line1" autoComplete="off" required />
        <TextField name="address.district" autoComplete="off" />
        <TextField name="address.city" autoComplete="off" required />
        <TextField name="address.postal_code" inputMode="numeric" autoComplete="off" />
        <TextField name="address.country" autoComplete="off" hint={t('countryHint')} />
      </fieldset>
    </>
  );
}

/** Yeni fatura bilgisinin türleri (koro-design `finans.html`: Tüzel kişi · Şahıs şirketi; sözleşmenin alt kümesi). */
const NEW_LEGAL_TYPES = [
  'company',
  'sole_prop',
] as const satisfies readonly (typeof LEGAL_TYPES)[number][];

/** Ülke seçici (prototip: yalnız Türkiye; değer ISO kodu, Go boşta da TR sayar). */
const COUNTRIES = ['TR'] as const;

/**
 * "Fatura bilgisi ekle" yan paneli (koro-design `finans.html` `#b-form`/`#e-form`; WEB-114): Unvan, Tür, VKN, vergi
 * dairesi, il, ilçe, adres, posta kodu, ülke, fatura e-postası, telefon ve MERSİS (isteğe bağlı). `createBuyerLegalParty`
 * `Idempotency-Key` gövdeye bağlı; adım yükseltme `useStepUpGuard`. Başarıda panel kapanır, liste yenilenir, "Fatura
 * bilgin doğrulamaya gönderildi." Yalnız şirket yöneticisine çizilir (ipucu; Go yine denetler).
 */
export function NewPartySheet({ orgId }: { orgId: string }) {
  const t = useTranslations('company.finance.parties');
  const [open, setOpen] = useState(false);
  return (
    <YanPanel
      open={open}
      onOpenChange={setOpen}
      title={t('form.title')}
      trigger={
        <SheetTrigger asChild>
          <button type="button" className={buttonVariants({ size: 'sm' })}>
            {t('add')}
          </button>
        </SheetTrigger>
      }
    >
      <CreatePartyForm
        orgId={orgId}
        onCreated={() => {
          setOpen(false);
          toast.success(t('form.sent'));
        }}
      />
    </YanPanel>
  );
}

function CreatePartyForm({ orgId, onCreated }: { orgId: string; onCreated: () => void }) {
  const t = useTranslations('company.finance.parties.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(createSchema, {
    legal_type: 'company',
    title: '',
    tax_office: '',
    tax_no: '',
    mersis_no: '',
    email: '',
    phone: '',
    address: { ...EMPTY_ADDRESS, country: 'TR' },
  });
  return (
    <ApiForm
      id="party-new"
      form={form}
      aria-label={t('title')}
      labels={{
        title: t('titleField'),
        legal_type: t('type'),
        tax_no: t('taxNo'),
        tax_office: t('taxOffice'),
        'address.city': t('city'),
        'address.district': t('district'),
        'address.line1': t('line1'),
        'address.postal_code': t('postalCode'),
        'address.country': t('country'),
        email: t('email'),
        phone: t('phone'),
        mersis_no: t('mersisNo'),
      }}
      submit={(body) =>
        guard(async () =>
          okData(await createBuyerLegalParty(orgId, body, { headers: idempotency.headers(body) })),
        )
      }
      onSuccess={() => {
        idempotency.reset();
        router.refresh();
        onCreated();
      }}
    >
      <div className="flex flex-col gap-4">
        <TextField name="title" autoComplete="organization" required />
        <RadioGroup
          name="legal_type"
          options={NEW_LEGAL_TYPES.map((value) => ({ value, label: t(`types.${value}`) }))}
          required
        />
        <TextField
          name="tax_no"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <TextField name="tax_office" autoComplete="off" required />
        <TextField name="address.city" autoComplete="off" required />
        <TextField name="address.district" autoComplete="off" />
        <TextAreaField name="address.line1" rows={3} required />
        <TextField name="address.postal_code" inputMode="numeric" autoComplete="off" />
        <SelectField
          name="address.country"
          options={COUNTRIES.map((value) => ({ value, label: t(`countries.${value}`) }))}
        />
        <TextField name="email" type="email" autoComplete="off" spellCheck={false} required />
        <TextField name="phone" type="tel" autoComplete="off" />
        <TextField name="mersis_no" inputMode="numeric" autoComplete="off" spellCheck={false} />
        <p className={ikincilClassName}>{t('note')}</p>
        <div className="flex flex-wrap gap-3 border-t pt-4">
          <SheetClose asChild>
            <button
              type="button"
              autoFocus
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('cancel')}
            </button>
          </SheetClose>
          <SubmitButton>{t('submit')}</SubmitButton>
        </div>
      </div>
    </ApiForm>
  );
}

export function EditPartyForm({
  orgId,
  party,
  etag,
}: {
  orgId: string;
  party: LegalPartyDTO;
  etag?: string;
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <EditForm orgId={orgId} party={party} send={version.send} />
    </Fragment>
  );
}

function EditForm({
  orgId,
  party,
  send,
}: {
  orgId: string;
  party: LegalPartyDTO;
  send: EtagVersion['send'];
}) {
  const t = useTranslations('purchases.parties');
  const router = useRouter();
  const guard = useStepUpGuard();
  const labels = usePartyLabels();
  const [saved, setSaved] = useState(false);
  const legalType = LEGAL_TYPES.find((value) => value === party.legal_type) ?? 'other';
  const form = useApiForm(updateSchema, {
    legal_type: legalType,
    title: party.title,
    tax_office: party.tax_office ?? '',
    tax_no: '',
    mersis_no: '',
    email: party.email ?? '',
    phone: party.phone ?? '',
    address: {
      line1: party.address?.line1 ?? '',
      district: party.address?.district ?? '',
      city: party.address?.city ?? '',
      postal_code: party.address?.postal_code ?? '',
      country: party.address?.country ?? '',
    },
  });
  return (
    <SectionCard aria-labelledby="party-edit-heading">
      <h2 id="party-edit-heading">{t('editTitle')}</h2>
      {party.status === 'verified' ? <p>{t('reverifyNote')}</p> : null}
      <SavedStatus saved={saved} />
      <ApiForm
        id="party-edit"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = dirtyValues(values, form.formState.dirtyFields);
            return okData(
              await send((headers) => updateLegalParty(orgId, party.party_id, body, { headers })),
            );
          })
        }
        onSuccess={() => {
          form.reset({ ...form.getValues(), tax_no: '', mersis_no: '' });
          setSaved(true);
          router.refresh();
        }}
      >
        <PartyFields current={party} />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
