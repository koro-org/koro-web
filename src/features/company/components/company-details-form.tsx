'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useOrgProfileVersion } from '@/features/org/components/org-profile-editor';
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
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { TAX_ID_CHECK, checkTaxId, isTaxIdKind, taxIdBody, type TaxIdKind } from '../tax-id';
import { COMPANY_FIELD_INVALID, CompanyFields, useCompanyFieldLabels } from './company-fields';
import { CompanyReviewBadges } from './company-review-badges';
import { TaxIdFields, useTaxIdLabels } from './tax-id-fields';

/**
 * Şirket alanları (`updateOrg` şirket alanları; WEB-013): sektör kodu, çalışan aralığı, merkez şehri, e-posta alan adı.
 * Kaynak org profiliyle aynıdır: `OrgProfileEditor`'ın ek alan yuvasında çizilir ve onun sürümünü kullanır
 * (`useOrgProfileVersion`; tek ETag, `If-Match`; WEB-016). Profil ya da logo kaydı bu formun sürümünü de ilerletir;
 * başkasının değişikliğinde hepsi birlikte güncel veriyle kurulur. Yalnız değişen alanlar gider. Merkez şehri
 * boşaltılırsa boş metin gider (sözleşme: "empty string clears it"); sektör, çalışan aralığı ve alan adının "temizle"
 * anlamı sözleşmede yok (boşsa gönderilmez). E-posta alan adı düzenleyebilene `getOrg`'da döner (BE-127) ve ön doludur;
 * doğrulanma zamanı yanında gösterilir; değişirse doğrulaması sıfırlanır (Go). Girdiler şirket kaydıyla ortak
 * (`CompanyFields`, WEB-036).
 *
 * Vergi kimliği (BE-165, Q-45; WEB-054): kayıtlı tür, Go'nun maskeli VKN'si (`tax_no`, `tax_no_masked`; platform
 * yöneticisine tam) ve vergi dairesi gösterilir; TCKN hiç gelmez ("kayıtlı, gösterilmez"). Numara girdisi boş başlar:
 * boş = değişmez, yazılırsa yeni kimlik gider (yalnız seçilen türünki, `taxIdBody`); tür değiştirilirse numara gerekir.
 * Vergi dairesi ön doludur; boşaltılırsa boş metin gider ve Go 422 `orgs.tax_id_required` ile reddeder (temizlenemez).
 * Rozetler Go'nun inceleme bayraklarından (`tax_id_valid`, `domain_verified`); vergi kimliği olmayan eski şirkete
 * "tamamla" uyarısı.
 *
 * Vergi kimliği değişimi (BE-183, WEB-078): kanıtın gerekip gerekmediğini yalnız Go bilir (maskeli VKN'den "aynı numara"
 * anlaşılmaz; aynı VKN, ilk kimlik ve inceleme bekleyen şirket kanıt istemez). Bu yüzden ilk gönderim kanıtsızdır; Go 403
 * `identity.reauth_required` derse hiçbir şey değişmemiştir: form korunur, sonucu anlatan uyarı ve kanıt alanı açılır,
 * aynı ETag'le yeniden gönderilir. Bu adım kaydetmeden önceki onaydır. Numara silinirse adım kapanır.
 *
 * BE-206 (Q-55, WEB-091): onaylı şirket artık incelemeye düşmez; `active` kalır, değişiklik yönetimin kuyruğuna
 * bayrakla gider (`company.tax_id_review_requested_at`). Uyarı bunu söyler (ret → askı); başarıda yanıtta bayrak varsa
 * "incelemeye gönderildi" bildirimi, kalıcı bant org çerçevesinde (`CompanyTaxIdNotice`). Platform yöneticisinin
 * düzeltmesi bayrak açmaz ve ret gerekçesini kaldırır (BE-208).
 */
const B = UpdateOrgBody.shape;

function detailsSchema(currentKind: TaxIdKind | undefined, proof: ReauthKind | 'none') {
  return z
    .object({
      sector_code: blankAsUndefined(B.sector_code),
      size_band: blankAsUndefined(B.size_band),
      hq_city: B.hq_city.unwrap(),
      email_domain: blankAsUndefined(B.email_domain),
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

export type CompanyDetailsView = {
  sector_code?: string;
  size_band?: string;
  hq_city?: string;
  email_domain?: string;
  domain_verified_at?: string;
  domain_verified?: boolean;
  tax_id_kind?: string;
  /** Go'nun döndürdüğü hâliyle (şirket rollerine son 4 hane maskeli). */
  tax_no?: string;
  tax_office?: string;
  tax_id_valid?: boolean;
};

export function CompanyDetailsForm({
  orgId,
  company,
  mfaEnabled,
  platformAdmin,
}: {
  orgId: string;
  company: CompanyDetailsView;
  /** Kanıt türü (`reauthKind`). */
  mfaEnabled: boolean;
  /** İpucu: platform yöneticisinin düzeltmesi inceleme açmaz (karar Go'da). */
  platformAdmin: boolean;
}) {
  const { send } = useOrgProfileVersion();
  const t = useTranslations('company.details');
  const format = useFormatter();
  const companyLabels = useCompanyFieldLabels();
  const taxLabels = useTaxIdLabels();
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const [proofAsked, setProofAsked] = useState(false);
  const [underReview, setUnderReview] = useState(false);
  const kind = reauthKind(mfaEnabled);
  const reauthLabels = useReauthLabels(kind);
  const currentKind = isTaxIdKind(company.tax_id_kind) ? company.tax_id_kind : undefined;
  const [proofOpen, setProofOpen] = useState(false);
  const schema = useMemo(
    () => detailsSchema(currentKind, proofOpen ? kind : 'none'),
    [currentKind, proofOpen, kind],
  );
  const form = useApiForm(schema, {
    sector_code: company.sector_code ?? '',
    size_band: company.size_band ?? '',
    hq_city: company.hq_city ?? '',
    email_domain: company.email_domain ?? '',
    tax_id_kind: currentKind ?? 'vkn',
    tax_no: '',
    tckn: '',
    tax_office: company.tax_office ?? '',
    reauth: EMPTY_REAUTH,
  });
  const [tax_id_kind, tax_no, tckn] = useWatch({
    control: form.control,
    name: ['tax_id_kind', 'tax_no', 'tckn'],
  });
  // Kanıt adımı yalnız gönderilecek yeni numara varken açık kalır (render sırasında türetilir).
  const proofNeeded =
    proofAsked && Object.keys(taxIdBody({ tax_id_kind, tax_no, tckn })).length > 0;
  if (proofOpen !== proofNeeded) setProofOpen(proofNeeded);
  return (
    <SectionCard aria-labelledby="company-details-title">
      <h2 id="company-details-title">{t('title')}</h2>
      <CompanyReviewBadges
        taxIdValid={company.tax_id_valid}
        domainVerified={company.domain_verified}
      />
      {company.tax_id_valid === false ? (
        <Notice variant="warning">{t('taxIdMissing')}</Notice>
      ) : null}
      <p>
        {currentKind === 'tckn'
          ? t('tcknOnFile')
          : currentKind === 'vkn'
            ? t('vknOnFile', { taxNo: company.tax_no ?? '' })
            : t('taxIdNone')}
      </p>
      <SavedStatus saved={saved} />
      {underReview ? <Notice role="status">{t('taxIdUnderReview')}</Notice> : null}
      <ApiForm
        id="company-details"
        form={form}
        labels={{ ...companyLabels, ...taxLabels, ...(proofNeeded ? reauthLabels : {}) }}
        invalidMessages={COMPANY_FIELD_INVALID}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            setUnderReview(false);
            const { tax_id_kind, tax_no, tckn, reauth, ...rest } = values;
            const body = {
              ...dirtyValues(rest, form.formState.dirtyFields),
              ...taxIdBody({ tax_id_kind, tax_no, tckn }),
              ...(proofNeeded ? { reauth } : {}),
            };
            try {
              const org = okData(await send((headers) => updateOrg(orgId, body, { headers })));
              return { org, proved: proofNeeded };
            } catch (error) {
              if (error instanceof ApiError && error.code === 'identity.reauth_required') {
                setProofAsked(true);
              }
              throw error;
            }
          })
        }
        onSuccess={({ org, proved }) => {
          // Yazılan numara ve kanıt formda kalmaz: kayıtlı kimlik yalnız Go'nun (maskeli) hâliyle görünür.
          form.reset({ ...form.getValues(), tax_no: '', tckn: '', reauth: EMPTY_REAUTH });
          setProofAsked(false);
          setUnderReview(proved && Boolean(org.company?.tax_id_review_requested_at));
          setSaved(true);
          router.refresh();
        }}
      >
        <CompanyFields emailDomainHint={t('emailDomainHint')} />
        <TaxIdFields current={{ kind: currentKind, taxNo: company.tax_no }} />
        {company.email_domain ? (
          <p>
            {company.domain_verified_at
              ? t('domainVerified', {
                  date: format.dateTime(new Date(company.domain_verified_at), {
                    dateStyle: 'medium',
                  }),
                })
              : t('domainNotVerified')}
          </p>
        ) : null}
        {proofNeeded ? (
          <>
            <Notice variant="warning">
              {t(platformAdmin ? 'taxIdChangeAdmin' : 'taxIdChangeWarning')}
            </Notice>
            <ReauthField kind={kind} />
          </>
        ) : null}
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
