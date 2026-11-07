'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useClearSessionState } from '@/features/auth/session-cleanup';
import { signInHref } from '@/features/public/components/sign-in-action';
import { Link } from '@/i18n/navigation';
import { createCompany } from '@/lib/api/generated/endpoints/orgs/orgs';
import { CreateCompanyBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { orgPanelPaths } from '@/lib/routes';

import { TAX_ID_CHECK, checkTaxId, taxIdBody } from '../tax-id';
import { COMPANY_FIELD_INVALID, CompanyFields, useCompanyFieldLabels } from './company-fields';
import { TaxIdFields, useTaxIdLabels } from './tax-id-fields';

/**
 * Şirket kaydı (`createCompany`; WEB-036, Q-33). Go şirketi `pending_review` açar (platform admin `adminVerifyOrg` ile
 * etkinleştirir), kaydedeni `company_owner` yapar ve şirket rolü MFA rolü olduğu için kaydedenin **bütün oturumlarını
 * kapatır** (`role_change`). Bu yüzden başarıdan sonra sayfa yenilenmez: istemci önbelleği ve sekmedeki sepetler
 * çıkıştaki gibi temizlenir (`useClearSessionState`), form yerine açıklama ve yeniden giriş bağlantısı gelir; girişten
 * sonra `?next=` yeni şirketin paneline döner (durumu `OrgShell` ve genel bakış gösterir).
 *
 * Şema `CreateCompanyBody`'den (Orval Zod; kural kopyası yok); şirket alanları profil düzenlemeyle ortak
 * (`CompanyFields`). Adres (slug) boşsa Go addan türetir. Vergi kimliği **zorunlu** (BE-165, Q-45; WEB-054): VKN ya da
 * şahıs şirketi için TCKN + vergi dairesi (`TaxIdFields`; istemcide yalnız biçim, sağlama Go'da; gövdeye yalnız seçilen
 * türün numarası: `taxIdBody`); eksikse Go 422 `orgs.tax_id_required` alanların yanında. Fatura unvanı, adres ve MERSİS
 * kayıttan sonra yasal tarafla verilir. Kimin kayıt açabileceğine (reşit, platform rolü yok; 03 k-cmp) Go karar verir.
 * `Idempotency-Key` gövdeye bağlı (yanıtsız kalan denemenin aynı gövdeyle yinelenmesi ikinci şirket açmaz); anahtar ve
 * gövde yalnız bellekte (TCKN hiçbir depoya girmez).
 */
const C = CreateCompanyBody.shape;

const schema = z
  .object({
    name: filled(C.name),
    slug: blankAsUndefined(C.slug),
    sector_code: C.sector_code,
    // Boş seçim "değer yok" demektir; sözleşmenin zorunlu enum'u onu istemcide durdurur (istek gitmez).
    size_band: blankAsUndefined(C.size_band),
    hq_city: blankAsUndefined(C.hq_city),
    website_url: blankAsUndefined(C.website_url),
    email_domain: blankAsUndefined(C.email_domain),
    // Tür yalnız formda; numaralardan yalnız seçilen türünki gider (`taxIdBody`).
    tax_id_kind: z.string(),
    tax_no: C.tax_no.unwrap(),
    tckn: C.tckn.unwrap(),
    tax_office: filled(C.tax_office.unwrap()),
  })
  .superRefine((values, ctx) => checkTaxId(values, ctx, { required: true }), TAX_ID_CHECK);

type Created = { orgId: string; name: string };

export function CompanyCreateForm() {
  const t = useTranslations('company.create');
  const tProfile = useTranslations('org.profile');
  const companyLabels = useCompanyFieldLabels();
  const taxLabels = useTaxIdLabels();
  const clearSessionState = useClearSessionState();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState<Created>();
  const form = useApiForm(schema, {
    name: '',
    slug: '',
    sector_code: '',
    size_band: '',
    hq_city: '',
    website_url: '',
    email_domain: '',
    tax_id_kind: 'vkn',
    tax_no: '',
    tckn: '',
    tax_office: '',
  });

  if (created) return <CompanyCreated created={created} />;

  return (
    <ApiForm
      id="company-create"
      form={form}
      invalidMessages={COMPANY_FIELD_INVALID}
      labels={{
        name: t('name'),
        slug: t('slug'),
        ...companyLabels,
        ...taxLabels,
        website_url: tProfile('website'),
      }}
      submit={async ({ tax_id_kind, tax_no, tckn, ...values }) => {
        const body = { ...values, ...taxIdBody({ tax_id_kind, tax_no, tckn }) };
        return okData(await createCompany(body, { headers: idempotency.headers(body) }));
      }}
      onSuccess={(org) => {
        idempotency.reset();
        // Go oturumları kapattı: çıkıştaki gibi kişisel istemci durumu kalmasın.
        clearSessionState();
        setCreated({ orgId: org.org_id, name: org.name });
      }}
    >
      <TextField name="name" autoComplete="organization" required />
      <TextField name="slug" spellCheck={false} autoCapitalize="off" hint={t('slugHint')} />
      <CompanyFields required emailDomainHint={t('emailDomainHint')} />
      <TaxIdFields required />
      <TextField
        name="website_url"
        type="url"
        inputMode="url"
        spellCheck={false}
        hint={t('websiteHint')}
      />
      <p>{t('legalNote')}</p>
      <p>{t('signOutNote')}</p>
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}

function CompanyCreated({ created }: { created: Created }) {
  const t = useTranslations('company.create.done');
  const next = orgPanelPaths('company', created.orgId).home;
  return (
    <ResultPanel title={t('title')}>
      <p>{t('pending', { name: created.name })}</p>
      <p>{t('signedOut')}</p>
      <p>
        <Link href={signInHref(next)}>{t('login')}</Link>
      </p>
    </ResultPanel>
  );
}
