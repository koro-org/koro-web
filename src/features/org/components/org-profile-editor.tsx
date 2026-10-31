'use client';

import { useTranslations } from 'next-intl';
import { createContext, Fragment, type ReactNode, useContext, useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { PublicImage } from '@/features/public/components/public-image';
import { useRouter } from '@/i18n/navigation';
import { updateOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import { UpdateOrgBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';

/**
 * Org profili (`updateOrg`; kulüp, şirket, üniversite ortak; WEB-010): ad, açıklama, şehir, web sitesi ve logo. Tek
 * kaynak, tek ETag: profil ve logo formu aynı sürümü paylaşır (`useEtagVersion`; `If-Match` zorunlu, bayatsa 412 →
 * "güncel hâlini yükle"). Yalnız değişen alanlar gider (`dirtyValues`); boş açıklama/web sitesi temizler (sözleşme).
 * Logo: `org_logo` yüklemesi (`orgId` zorunlu) → `logo_file_id`; virüs taraması bitince public logo görünür.
 *
 * Ek alan yuvası (WEB-016): türe özgü alanlar (şirket panelinde `CompanyDetailsForm`) `children` olarak verilir ve
 * aynı sürümü `useOrgProfileVersion()` ile kullanır. Böylece bir formun kaydı öbürünün `If-Match`'ini de ilerletir
 * (ayrı ETag tutup kendi kaydından sonra 412 alma riski yok), bayatlık bildirimi tek, yeniden kurulum hepsinde birlikte.
 */
const B = UpdateOrgBody.shape;

const profileSchema = z.object({
  name: filled(B.name.unwrap()),
  description: B.description.unwrap(),
  city: B.city.unwrap(),
  website_url: B.website_url.unwrap(),
});

const logoSchema = z.object({ logo: fileSchema('org_logo') });

export type OrgProfileView = {
  name: string;
  description?: string;
  city?: string;
  website_url?: string;
};

const OrgProfileVersion = createContext<EtagVersion | null>(null);

/** `OrgProfileEditor` yuvasındaki ek formun org sürümü (`getOrg` ETag'i; profil ve logo formuyla ortak). */
export function useOrgProfileVersion(): EtagVersion {
  const version = useContext(OrgProfileVersion);
  if (!version) throw new Error('useOrgProfileVersion: OrgProfileEditor içinde kullanılmalı');
  return version;
}

export function OrgProfileEditor({
  orgId,
  org,
  logoUrl,
  etag,
  children,
}: {
  orgId: string;
  org: OrgProfileView;
  /** Kalıcı public logo adresi (`publicMediaUrl` süzgecinden; yoksa önizleme yok). */
  logoUrl?: string;
  etag?: string;
  /** Ek alan yuvası: aynı kaynağı (`updateOrg`) güncelleyen türe özgü formlar; sürümü `useOrgProfileVersion`. */
  children?: ReactNode;
}) {
  const version = useEtagVersion(etag);
  return (
    <OrgProfileVersion.Provider value={version}>
      <Fragment key={version.generation}>
        <StaleNotice stale={version.stale} />
        <ProfileForm orgId={orgId} org={org} version={version} />
        <LogoForm orgId={orgId} logoUrl={logoUrl} version={version} />
        {children}
      </Fragment>
    </OrgProfileVersion.Provider>
  );
}

function ProfileForm({
  orgId,
  org,
  version,
}: {
  orgId: string;
  org: OrgProfileView;
  version: EtagVersion;
}) {
  const t = useTranslations('org.profile');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(profileSchema, {
    name: org.name,
    description: org.description ?? '',
    city: org.city ?? '',
    website_url: org.website_url ?? '',
  });
  return (
    <SectionCard aria-labelledby="org-profile-title">
      <h2 id="org-profile-title">{t('title')}</h2>
      <SavedStatus saved={saved} />
      <ApiForm
        id="org-profile"
        form={form}
        labels={{
          name: t('name'),
          description: t('description'),
          city: t('city'),
          website_url: t('website'),
        }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = dirtyValues(values, form.formState.dirtyFields);
            return okData(await version.send((headers) => updateOrg(orgId, body, { headers })));
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        <TextField name="name" autoComplete="organization" required />
        <TextAreaField name="description" rows={6} hint={t('descriptionHint')} />
        <TextField name="city" autoComplete="address-level2" />
        <TextField
          name="website_url"
          type="url"
          inputMode="url"
          spellCheck={false}
          hint={t('websiteHint')}
        />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

function LogoForm({
  orgId,
  logoUrl,
  version,
}: {
  orgId: string;
  logoUrl?: string;
  version: EtagVersion;
}) {
  const t = useTranslations('org.profile');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(logoSchema, {});
  const setLogo = async (logoFileId: string) =>
    okData(
      await version.send((headers) => updateOrg(orgId, { logo_file_id: logoFileId }, { headers })),
    );
  return (
    <SectionCard aria-labelledby="org-logo-title">
      <h2 id="org-logo-title">{t('logoTitle')}</h2>
      {logoUrl ? <PublicImage src={logoUrl} alt={t('logoAlt')} /> : <p>{t('noLogo')}</p>}
      <p>{t('logoScanNote')}</p>
      <SavedStatus saved={saved} />
      <ApiForm
        id="org-logo"
        form={form}
        labels={{ logo: t('logo') }}
        submit={({ logo }) =>
          guard(async () => {
            setSaved(false);
            return uploadAndAttach(logo, 'org_logo', setLogo, { orgId });
          })
        }
        onSuccess={() => {
          form.reset({});
          setSaved(true);
          router.refresh();
        }}
      >
        <FileField
          name="logo"
          accept={UPLOAD_RULES.org_logo.mime_types}
          hint={t('logoHint', { mb: maxMegabytes('org_logo') })}
          required
        />
        <SubmitButton>{t('uploadLogo')}</SubmitButton>
      </ApiForm>
      {logoUrl ? (
        <ActionButton
          run={() => setLogo('')}
          confirm={t('removeLogoConfirm')}
          onDone={() => router.refresh()}
        >
          {t('removeLogo')}
        </ActionButton>
      ) : null}
    </SectionCard>
  );
}
