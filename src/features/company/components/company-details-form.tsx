'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SIZE_BANDS } from '@/features/companies/view';
import { useRouter } from '@/i18n/navigation';
import { updateOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import { UpdateOrgBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';

/**
 * Şirket alanları (`updateOrg` şirket alanları; WEB-013): sektör kodu, çalışan aralığı, merkez şehri, e-posta alan adı.
 * Kaynak org profiliyle aynıdır (`getOrg` ETag'i, `If-Match`); profil formu kaydedilip sayfa yenilenince bu form da
 * güncel veriyle kurulur (`useEtagVersion` → `key={generation}`). Yalnız değişen alanlar gider; boş alan gönderilmez
 * (bu alanların "temizle" anlamı sözleşmede yok). E-posta alan adı `getOrg`'da dönmediği için ön dolu değildir: yazılırsa
 * değişir ve doğrulaması sıfırlanır (Go).
 */
const B = UpdateOrgBody.shape;

const schema = z.object({
  sector_code: blankAsUndefined(B.sector_code),
  size_band: blankAsUndefined(B.size_band),
  hq_city: blankAsUndefined(B.hq_city),
  email_domain: blankAsUndefined(B.email_domain),
});

export type CompanyDetailsView = { sector_code?: string; size_band?: string; hq_city?: string };

export function CompanyDetailsForm({
  orgId,
  company,
  etag,
}: {
  orgId: string;
  company: CompanyDetailsView;
  etag?: string;
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <DetailsForm orgId={orgId} company={company} send={version.send} />
    </Fragment>
  );
}

function DetailsForm({
  orgId,
  company,
  send,
}: {
  orgId: string;
  company: CompanyDetailsView;
  send: EtagVersion['send'];
}) {
  const t = useTranslations('company.details');
  const tSize = useTranslations('companies.sizeBands');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(schema, {
    sector_code: company.sector_code ?? '',
    size_band: company.size_band ?? '',
    hq_city: company.hq_city ?? '',
    email_domain: '',
  });
  return (
    <section aria-labelledby="company-details-title">
      <h2 id="company-details-title">{t('title')}</h2>
      <SavedStatus saved={saved} />
      <ApiForm
        id="company-details"
        form={form}
        labels={{
          sector_code: t('sector'),
          size_band: t('size'),
          hq_city: t('hqCity'),
          email_domain: t('emailDomain'),
        }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = dirtyValues(values, form.formState.dirtyFields);
            return okData(await send((headers) => updateOrg(orgId, body, { headers })));
          })
        }
        onSuccess={() => {
          form.reset({ ...form.getValues(), email_domain: '' });
          setSaved(true);
          router.refresh();
        }}
      >
        <TextField name="sector_code" spellCheck={false} hint={t('sectorHint')} />
        <SelectField
          name="size_band"
          empty={t('chooseSize')}
          options={SIZE_BANDS.map((value) => ({ value, label: tSize(value) }))}
        />
        <TextField name="hq_city" autoComplete="address-level2" />
        <TextField
          name="email_domain"
          spellCheck={false}
          autoCapitalize="off"
          hint={t('emailDomainHint')}
        />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
