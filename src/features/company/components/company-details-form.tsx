'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useOrgProfileVersion } from '@/features/org/components/org-profile-editor';
import { useRouter } from '@/i18n/navigation';
import { updateOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import { UpdateOrgBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { CompanyFields, useCompanyFieldLabels } from './company-fields';

/**
 * Şirket alanları (`updateOrg` şirket alanları; WEB-013): sektör kodu, çalışan aralığı, merkez şehri, e-posta alan adı.
 * Kaynak org profiliyle aynıdır: `OrgProfileEditor`'ın ek alan yuvasında çizilir ve onun sürümünü kullanır
 * (`useOrgProfileVersion`; tek ETag, `If-Match`; WEB-016). Profil ya da logo kaydı bu formun sürümünü de ilerletir;
 * başkasının değişikliğinde hepsi birlikte güncel veriyle kurulur. Yalnız değişen alanlar gider. Merkez şehri
 * boşaltılırsa boş metin gider (sözleşme: "empty string clears it"); sektör, çalışan aralığı ve alan adının "temizle"
 * anlamı sözleşmede yok (boşsa gönderilmez). E-posta alan adı düzenleyebilene `getOrg`'da döner (BE-127) ve ön doludur;
 * doğrulanma zamanı yanında gösterilir; değişirse doğrulaması sıfırlanır (Go). Girdiler şirket kaydıyla ortak
 * (`CompanyFields`, WEB-036).
 */
const B = UpdateOrgBody.shape;

const schema = z.object({
  sector_code: blankAsUndefined(B.sector_code),
  size_band: blankAsUndefined(B.size_band),
  hq_city: B.hq_city.unwrap(),
  email_domain: blankAsUndefined(B.email_domain),
});

export type CompanyDetailsView = {
  sector_code?: string;
  size_band?: string;
  hq_city?: string;
  email_domain?: string;
  domain_verified_at?: string;
};

export function CompanyDetailsForm({
  orgId,
  company,
}: {
  orgId: string;
  company: CompanyDetailsView;
}) {
  const { send } = useOrgProfileVersion();
  const t = useTranslations('company.details');
  const format = useFormatter();
  const labels = useCompanyFieldLabels();
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(schema, {
    sector_code: company.sector_code ?? '',
    size_band: company.size_band ?? '',
    hq_city: company.hq_city ?? '',
    email_domain: company.email_domain ?? '',
  });
  return (
    <SectionCard aria-labelledby="company-details-title">
      <h2 id="company-details-title">{t('title')}</h2>
      <SavedStatus saved={saved} />
      <ApiForm
        id="company-details"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = dirtyValues(values, form.formState.dirtyFields);
            return okData(await send((headers) => updateOrg(orgId, body, { headers })));
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        <CompanyFields emailDomainHint={t('emailDomainHint')} />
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
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
