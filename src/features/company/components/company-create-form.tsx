'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { ComboboxField } from '@/components/forms/combobox-field';
import { focusOnMount } from '@/components/forms/focus';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { istekKimligi, bolumHatasiMi } from '@/components/koro/panel/hata';
import { cumleSinifi, YalinKart } from '@/components/koro/panel/panel-p2';
import { baglantiClassName, HataKutusu, ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import type { SectorOption } from '@/features/companies/sectors';
import { SIZE_BANDS } from '@/features/companies/view';
import { useClearSessionState } from '@/features/auth/session-cleanup';
import { signInHref } from '@/features/public/components/sign-in-action';
import { Link } from '@/i18n/navigation';
import { createCompany } from '@/lib/api/generated/endpoints/orgs/orgs';
import { CreateCompanyBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { COMPANY_PANEL_PATH, orgPanelPaths } from '@/lib/routes';

import { TAX_ID_CHECK, checkTaxId, taxIdBody } from '../tax-id';
import { COMPANY_FIELD_INVALID, useCompanyFieldLabels } from './company-fields';
import { TaxIdFields, useTaxIdLabels } from './tax-id-fields';

/**
 * Şirket kaydı (`createCompany`; WEB-036, Q-33). Go şirketi `pending_review` açar (platform admin `adminVerifyOrg` ile
 * etkinleştirir), kaydedeni `company_owner` yapar ve şirket rolü MFA rolü olduğu için kaydedenin **bütün oturumlarını
 * kapatır** (`role_change`). Bu yüzden başarıdan sonra sayfa yenilenmez: istemci önbelleği ve sekmedeki sepetler
 * çıkıştaki gibi temizlenir (`useClearSessionState`), form yerine açıklama ve yeniden giriş bağlantısı gelir; girişten
 * sonra `?next=` yeni şirketin paneline döner (durumu `OrgShell` ve genel bakış gösterir).
 *
 * Şema `CreateCompanyBody`'den (Orval Zod; kural kopyası yok); şirket alanları profil düzenlemeyle ortak
 * (`useCompanyFieldLabels`); sektör Go'nun kataloğundan (`sectors`; aramalı seçici, WEB-129). Adres (slug) boşsa Go addan türetir. Vergi kimliği **zorunlu** (BE-165, Q-45; WEB-054): VKN ya da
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
    sector_code: filled(C.sector_code),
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

/** Gönderim ağ ya da sunucu hatasıyla düştüyse (bilgiler formda kalır): "Kaydın gönderilemedi." + istek kimliği. */
type Failed = { requestId?: string };

export function CompanyCreateForm({
  sectors,
  hasCompany = false,
}: {
  sectors: readonly SectorOption[];
  hasCompany?: boolean;
}) {
  const t = useTranslations('company.create');
  const tSize = useTranslations('companies.sizeBands');
  const companyLabels = useCompanyFieldLabels();
  const taxLabels = useTaxIdLabels();
  const clearSessionState = useClearSessionState();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState<Created>();
  const [failed, setFailed] = useState<Failed>();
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
    // Prototip `basvuru.html`: alanlar sütunun tamamını kaplar (`max-w-xl` sınırı yok).
    <div className="flex flex-col gap-6 [&_input:not([type=checkbox],[type=radio])]:max-w-none [&_select]:max-w-none">
      <header className="flex flex-col items-start gap-3">
        {hasCompany ? (
          <Link href={COMPANY_PANEL_PATH} className={baglantiClassName}>
            {t('backToCompany')}
          </Link>
        ) : null}
        <h1 className="m-0 panel-baslik-1">{t('title')}</h1>
        <p className={ikincilClassName}>{t('reviewNote')}</p>
      </header>
      <ApiForm
        id="company-create"
        form={form}
        invalidMessages={COMPANY_FIELD_INVALID}
        labels={{
          name: t('name'),
          ...companyLabels,
          ...taxLabels,
          website_url: t('website'),
          slug: t('slug'),
        }}
        submit={async ({ tax_id_kind, tax_no, tckn, ...values }) => {
          setFailed(undefined);
          const body = { ...values, ...taxIdBody({ tax_id_kind, tax_no, tckn }) };
          try {
            return okData(await createCompany(body, { headers: idempotency.headers(body) }));
          } catch (error) {
            if (bolumHatasiMi(error)) {
              const requestId = istekKimligi(error);
              setFailed(requestId ? { requestId } : {});
            }
            throw error;
          }
        }}
        onSuccess={(org) => {
          idempotency.reset();
          // Go oturumları kapattı: çıkıştaki gibi kişisel istemci durumu kalmasın.
          clearSessionState();
          setCreated({ orgId: org.org_id, name: org.name });
        }}
      >
        <div className="flex flex-col gap-5 [&_div]:mb-0 [&_fieldset]:mb-0">
          {failed ? (
            <HataKutusu
              title={t('failedTitle')}
              body={
                <>
                  {t('failedBody')}
                  {failed.requestId ? (
                    <span className="block wrap-anywhere">
                      {t('requestId', { id: failed.requestId })}
                    </span>
                  ) : null}
                </>
              }
            />
          ) : null}
          <h2 className="m-0 panel-baslik-2">{t('detailsHeading')}</h2>
          <TextField name="name" autoComplete="organization" required />
          <div className={twoColumns}>
            <ComboboxField
              name="sector_code"
              options={sectors}
              placeholder={t('chooseSector')}
              required
            />
            <SelectField
              name="size_band"
              empty={t('chooseSize')}
              options={SIZE_BANDS.map((value) => ({ value, label: tSize(value) }))}
              required
            />
          </div>
          <div className={twoColumns}>
            <TextField name="hq_city" autoComplete="address-level2" />
            <TextField
              name="email_domain"
              spellCheck={false}
              autoCapitalize="off"
              hint={t('emailDomainHint')}
            />
          </div>
          <TextField
            name="website_url"
            type="url"
            inputMode="url"
            spellCheck={false}
            hint={t('websiteHint')}
          />
          <h2 className="m-0 border-t pt-5 panel-baslik-2">{t('taxHeading')}</h2>
          <TaxIdFields required />
          <h2 className="m-0 border-t pt-5 panel-baslik-2">{t('pageHeading')}</h2>
          <TextField name="slug" spellCheck={false} autoCapitalize="off" hint={t('slugHint')} />
          <div>
            <SubmitButton>{failed ? t('retry') : t('submit')}</SubmitButton>
          </div>
        </div>
      </ApiForm>
    </div>
  );
}

const twoColumns = 'grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2';

/**
 * Kayıt alındı (koro-design `basvuru.html` `durum=gonderildi`): "Şirket kaydın alındı" + kart. Go bütün oturumları
 * kapattığı için "Panele git" ve "Şirketlerimi gör" yeniden girişten geçer (`?next=`); oturumun kapandığı söylenir.
 */
function CompanyCreated({ created }: { created: Created }) {
  const t = useTranslations('company.create.done');
  const next = orgPanelPaths('company', created.orgId).home;
  return (
    <div className="flex flex-col gap-6">
      <h1 ref={focusOnMount} tabIndex={-1} className="m-0 panel-baslik-1 outline-none">
        {t('title')}
      </h1>
      <YalinKart>
        <div role="status" className="flex flex-col items-start gap-3">
          <p className={cumleSinifi}>{t('lead')}</p>
          <p className={ikincilClassName}>{t('pending', { name: created.name })}</p>
          <p className={ikincilClassName}>{t('signedOut')}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={signInHref(next)} className={buttonVariants({ size: 'sm' })}>
              {t('toPanel')}
            </Link>
            <Link
              href={signInHref(COMPANY_PANEL_PATH)}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('toCompanies')}
            </Link>
          </div>
        </div>
      </YalinKart>
    </div>
  );
}
