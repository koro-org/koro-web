'use client';

import { RotateCcwIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useMemo, useState, useTransition } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { ComboboxField } from '@/components/forms/combobox-field';
import {
  FileField,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { BolumBasligi, HataKutusu, panelKartClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SaveBar } from '@/components/ui/save-bar';
import { toast } from '@/components/ui/toast';
import { type SectorOption, sectorName } from '@/features/companies/sectors';
import { SIZE_BANDS } from '@/features/companies/view';
import { optionalFileSchema, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import {
  EMPTY_REAUTH,
  ReauthField,
  reauthKind,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { updateOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import { UpdateOrgBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { ApiError, okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { cn } from '@/lib/utils';

import { TAX_ID_CHECK, checkTaxId, isTaxIdKind, taxIdBody, type TaxIdKind } from '../tax-id';
import { COMPANY_FIELD_INVALID, useCompanyFieldLabels } from './company-fields';
import { TaxIdFields, useTaxIdLabels } from './tax-id-fields';

/**
 * Ayarlar → Şirket profili (koro-design `ayarlar.html` `adim=profil`; WEB-013 → WEB-114): iki kart ("Şirket bilgileri",
 * "Vergi kimliği") tek form, tek `updateOrg` PATCH'i ve tek ETag (`If-Match`; 412 → "Bu bilgiler sen düzenlerken
 * değişti." + "Güncel hâli yükle"). Kaydet düğmesi kartlarda yok: değişiklik varken altta yapışkan çubuk ("Güncellemediğin
 * değişiklikler var." · "Değişiklikleri at" · "Bilgileri güncelle"; `SaveBar`). Yalnız değişen alanlar gider
 * (`dirtyValues`); logo seçildiyse önce `org_logo` yüklenir, kimliği aynı PATCH'e girer (`uploadAndAttach`; hata olursa
 * dosya silinir). Boş web sitesi, açıklama ve merkez şehri temizler (sözleşme); sektör, çalışan aralığı ve alan adının
 * "temizle" anlamı yok (boşsa gönderilmez). Sektör Go'nun kataloğundan aramalı seçici (`sectors`; WEB-129).
 *
 * Vergi kimliği (BE-165/183/206; WEB-054, WEB-078, WEB-091 kuralları aynen): numara girdisi hiçbir zaman ön dolu değildir
 * (VKN yalnız Go'nun maskesiyle ipucunda, TCKN hiç); boş = değişmez, yazılırsa yalnız seçilen türün numarası gider
 * (`taxIdBody`); tür değişirse numara gerekir. Kanıt gerekip gerekmediğini Go bilir: ilk gönderim kanıtsız, 403
 * `identity.reauth_required` → form korunur, uyarı + kanıt alanı açılır, aynı ETag'le yeniden gönderilir. Başarıda
 * inceleme bayrağı varsa "incelemeye gönderildi". Rozetler Go'nun bayraklarından (`tax_id_valid`, `domain_verified`;
 * askıdaki retle "Vergi kimliği reddedildi").
 */
const B = UpdateOrgBody.shape;

function settingsSchema(currentKind: TaxIdKind | undefined, proof: ReauthKind | 'none') {
  return z
    .object({
      name: filled(B.name.unwrap()),
      sector_code: blankAsUndefined(B.sector_code),
      size_band: blankAsUndefined(B.size_band),
      hq_city: B.hq_city.unwrap(),
      website_url: B.website_url.unwrap(),
      description: B.description.unwrap(),
      email_domain: blankAsUndefined(B.email_domain),
      logo: optionalFileSchema('org_logo'),
      tax_id_kind: z.string(),
      tax_no: B.tax_no.unwrap(),
      tckn: B.tckn.unwrap(),
      tax_office: B.tax_office.unwrap(),
      reauth: reauthSchema(B.reauth, proof),
    })
    .superRefine(
      (values, ctx) => checkTaxId(values, ctx, { required: false, currentKind }),
      TAX_ID_CHECK,
    );
}

export type CompanySettingsView = {
  name: string;
  website_url?: string;
  description?: string;
  sector_code?: string;
  size_band?: string;
  hq_city?: string;
  email_domain?: string;
  domain_verified?: boolean;
  tax_id_kind?: string;
  /** Go'nun döndürdüğü hâliyle (şirket rollerine son 4 hane maskeli). */
  tax_no?: string;
  tax_office?: string;
  tax_id_valid?: boolean;
  /** Vergi kimliği reddedildi ve şirket askıda (`companyTaxIdState` → `rejected`). */
  tax_id_rejected?: boolean;
  tax_id_rejection_reason?: string;
};

export function CompanySettingsForm({
  orgId,
  company,
  sectors,
  etag,
  mfaEnabled,
  platformAdmin,
}: {
  orgId: string;
  company: CompanySettingsView;
  /** Sektör kataloğu (`loadCompanySectors`). */
  sectors: readonly SectorOption[];
  etag?: string;
  /** Kanıt türü (`reauthKind`). */
  mfaEnabled: boolean;
  /** İpucu: platform yöneticisinin düzeltmesi inceleme açmaz (karar Go'da). */
  platformAdmin: boolean;
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      {version.stale ? <StaleBox /> : null}
      <SettingsForm
        orgId={orgId}
        company={company}
        sectors={sectors}
        version={version}
        mfaEnabled={mfaEnabled}
        platformAdmin={platformAdmin}
      />
    </Fragment>
  );
}

/** 412: "Bu bilgiler sen düzenlerken değişti." + "Güncel hâli yükle" (`router.refresh()`; yeni ETag formu kurar). */
function StaleBox() {
  const t = useTranslations('company.settings.profile');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <HataKutusu
      title={t('staleTitle')}
      body={t('staleBody')}
      action={
        <button
          type="button"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          aria-disabled={pending || undefined}
          onClick={() => startTransition(() => router.refresh())}
        >
          <RotateCcwIcon aria-hidden="true" />
          {t('staleReload')}
        </button>
      }
    />
  );
}

function SettingsForm({
  orgId,
  company,
  sectors,
  version,
  mfaEnabled,
  platformAdmin,
}: {
  orgId: string;
  company: CompanySettingsView;
  sectors: readonly SectorOption[];
  version: EtagVersion;
  mfaEnabled: boolean;
  platformAdmin: boolean;
}) {
  const t = useTranslations('company.settings.profile');
  const tDetails = useTranslations('company.details');
  const tReview = useTranslations('company.review');
  const tSize = useTranslations('companies.sizeBands');
  const companyLabels = useCompanyFieldLabels();
  const taxLabels = useTaxIdLabels();
  const router = useRouter();
  const guard = useStepUpGuard();
  const [proofAsked, setProofAsked] = useState(false);
  const [underReview, setUnderReview] = useState(false);
  const kind = reauthKind(mfaEnabled);
  const reauthLabels = useReauthLabels(kind);
  const currentKind = isTaxIdKind(company.tax_id_kind) ? company.tax_id_kind : undefined;
  const [proofOpen, setProofOpen] = useState(false);
  const schema = useMemo(
    () => settingsSchema(currentKind, proofOpen ? kind : 'none'),
    [currentKind, proofOpen, kind],
  );
  // Katalogdan önceki serbest kod: seçici boş kalır, kod ipucunda yazar; yeni sektör seçilmedikçe alan gönderilmez.
  const legacySector =
    company.sector_code && !sectorName(sectors, company.sector_code)
      ? company.sector_code
      : undefined;
  const defaults = {
    name: company.name,
    sector_code: legacySector ? '' : (company.sector_code ?? ''),
    size_band: company.size_band ?? '',
    hq_city: company.hq_city ?? '',
    website_url: company.website_url ?? '',
    description: company.description ?? '',
    email_domain: company.email_domain ?? '',
    tax_id_kind: currentKind ?? 'vkn',
    tax_no: '',
    tckn: '',
    tax_office: company.tax_office ?? '',
    reauth: EMPTY_REAUTH,
  };
  const form = useApiForm(schema, defaults);
  const [tax_id_kind, tax_no, tckn] = useWatch({
    control: form.control,
    name: ['tax_id_kind', 'tax_no', 'tckn'],
  });
  // Kanıt adımı yalnız gönderilecek yeni numara varken açık kalır (render sırasında türetilir).
  const proofNeeded =
    proofAsked && Object.keys(taxIdBody({ tax_id_kind, tax_no, tckn })).length > 0;
  if (proofOpen !== proofNeeded) setProofOpen(proofNeeded);
  const dirty = form.formState.isDirty;
  const sizes = SIZE_BANDS.map((value) => ({ value, label: tSize(value) }));
  const card = cn(panelKartClassName, 'flex flex-col gap-5 [&_div]:mb-0 [&_fieldset]:mb-0');
  return (
    <ApiForm
      id="company-settings"
      form={form}
      aria-label={t('formLabel')}
      labels={{
        name: t('name'),
        ...companyLabels,
        website_url: t('website'),
        description: t('description'),
        logo: t('logo'),
        ...taxLabels,
        ...(proofNeeded ? reauthLabels : {}),
      }}
      invalidMessages={COMPANY_FIELD_INVALID}
      submit={(values) =>
        guard(async () => {
          setUnderReview(false);
          const { tax_id_kind, tax_no, tckn, reauth, logo, ...rest } = values;
          const body = {
            ...dirtyValues(rest, form.formState.dirtyFields),
            ...taxIdBody({ tax_id_kind, tax_no, tckn }),
            ...(proofNeeded ? { reauth } : {}),
          };
          const send = async (extra: { logo_file_id?: string }) => {
            try {
              return okData(
                await version.send((headers) =>
                  updateOrg(orgId, { ...body, ...extra }, { headers }),
                ),
              );
            } catch (error) {
              if (error instanceof ApiError && error.code === 'identity.reauth_required') {
                setProofAsked(true);
              }
              throw error;
            }
          };
          const org = logo
            ? await uploadAndAttach(logo, 'org_logo', (id) => send({ logo_file_id: id }), {
                orgId,
              })
            : await send({});
          return { org, proved: proofNeeded };
        })
      }
      onSuccess={({ org, proved }) => {
        // Yazılan numara ve kanıt formda kalmaz: kayıtlı kimlik yalnız Go'nun (maskeli) hâliyle görünür.
        form.reset({
          ...form.getValues(),
          logo: undefined,
          tax_no: '',
          tckn: '',
          reauth: EMPTY_REAUTH,
        });
        setProofAsked(false);
        setUnderReview(proved && Boolean(org.company?.tax_id_review_requested_at));
        toast.success(t('saved'));
        router.refresh();
      }}
    >
      <div className="flex flex-col gap-6">
        {underReview ? <Notice role="status">{tDetails('taxIdUnderReview')}</Notice> : null}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <section aria-labelledby="ayar-bilgiler" className={card}>
            <BolumBasligi id="ayar-bilgiler">{t('infoTitle')}</BolumBasligi>
            <TextField name="name" autoComplete="organization" required />
            <ComboboxField
              name="sector_code"
              options={sectors}
              placeholder={tDetails('chooseSector')}
              hint={legacySector ? tDetails('sectorLegacy', { code: legacySector }) : undefined}
            />
            <SelectField name="size_band" empty={tDetails('chooseSize')} options={sizes} />
            <TextField name="hq_city" autoComplete="address-level2" />
            <TextField name="website_url" type="url" inputMode="url" spellCheck={false} />
            <TextField name="email_domain" spellCheck={false} autoCapitalize="off" />
            <TextAreaField name="description" rows={4} />
            <FileField name="logo" accept={UPLOAD_RULES.org_logo.mime_types} hint={t('logoHint')} />
          </section>
          <section aria-labelledby="ayar-vergi" className={card}>
            <BolumBasligi id="ayar-vergi">{t('taxTitle')}</BolumBasligi>
            <TaxIdFields current={{ kind: currentKind, taxNo: company.tax_no }} />
            <p className="m-0 flex flex-wrap gap-2">
              {company.tax_id_rejected ? (
                <DurumCipi ton="hata" simge="hata">
                  {t('taxRejected')}
                </DurumCipi>
              ) : company.tax_id_valid === undefined ? null : (
                <DurumCipi
                  ton={company.tax_id_valid ? 'basari' : 'uyari'}
                  simge={company.tax_id_valid ? 'onay' : 'uyari'}
                >
                  {company.tax_id_valid ? tReview('taxIdValid') : tReview('taxIdInvalid')}
                </DurumCipi>
              )}
              {company.domain_verified === undefined ? null : (
                <DurumCipi
                  ton={company.domain_verified ? 'basari' : 'notr'}
                  {...(company.domain_verified ? { simge: 'onay' as const } : {})}
                >
                  {company.domain_verified
                    ? tReview('domainVerified')
                    : tReview('domainUnverified')}
                </DurumCipi>
              )}
            </p>
            {proofNeeded ? (
              <>
                <Notice variant="warning">
                  {tDetails(platformAdmin ? 'taxIdChangeAdmin' : 'taxIdChangeWarning')}
                </Notice>
                <ReauthField kind={kind} />
              </>
            ) : null}
          </section>
        </div>
        <SaveBar visible={dirty} message={t('dirty')}>
          <button
            type="button"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            onClick={() => {
              setProofAsked(false);
              form.reset(defaults);
            }}
          >
            {t('discard')}
          </button>
          <SubmitButton>{t('submit')}</SubmitButton>
        </SaveBar>
      </div>
    </ApiForm>
  );
}
