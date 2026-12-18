'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { useFieldArray } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import { updateClub } from '@/lib/api/generated/endpoints/directory/directory';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';

import {
  catalogBody,
  type CatalogClub,
  catalogDefaults,
  catalogSchema,
  CLUB_CATEGORIES,
  FOUNDED_YEAR_MAX,
  JOIN_POLICIES,
  MAX_SOCIAL_LINKS,
} from '../catalog';

/**
 * Kulübün katalog bilgisi (`updateClub`, `If-Match` = `getClub`'ın ETag'i; WEB-010): kategori, katılım politikası,
 * kuruluş yılı, sosyal bağlantılar. İnanç/siyaset/kimlik kategorisi önce hassas bayrak ister (Go 422
 * `directory.sensitivity_required`; bayrağı platform yöneticisi koyar, talep aşağıdaki formdan).
 */
export function ClubCatalogForm({ club, etag }: { club: CatalogClub; etag?: string }) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <CatalogForm club={club} version={version} />
    </Fragment>
  );
}

function CatalogForm({ club, version }: { club: CatalogClub; version: EtagVersion }) {
  const t = useTranslations('club.catalog');
  const tClubs = useTranslations('clubs');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(catalogSchema, catalogDefaults(club));
  const links = useFieldArray({ control: form.control, name: 'links' });
  const linkLabels = Object.fromEntries(
    links.fields.flatMap((_, i) => [
      [`links.${i}.network`, t('network', { n: i + 1 })],
      [`links.${i}.url`, t('url', { n: i + 1 })],
    ]),
  );

  return (
    <SectionCard aria-labelledby="club-catalog-title">
      <h2 id="club-catalog-title">{t('title')}</h2>
      <SavedStatus saved={saved} />
      <ApiForm
        id="club-catalog"
        form={form}
        labels={{
          category: t('category'),
          join_policy: t('joinPolicy'),
          founded_year: t('foundedYear'),
          links: t('links'),
          ...linkLabels,
        }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = catalogBody(values, form.formState.dirtyFields);
            return okData(
              await version.send((headers) => updateClub(club.club_id, body, { headers })),
            );
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        <SelectField
          name="category"
          options={CLUB_CATEGORIES.map((value) => ({
            value,
            label: tClubs(`categories.${value}`),
          }))}
          hint={t('categoryHint')}
          required
        />
        <RadioGroup
          name="join_policy"
          options={JOIN_POLICIES.map((value) => ({
            value,
            label: tClubs(`joinPolicies.${value}`),
            description: t(`joinPolicyDescriptions.${value}`),
          }))}
          required
        />
        <TextField
          name="founded_year"
          type="number"
          inputMode="numeric"
          hint={t('foundedYearHint', { max: FOUNDED_YEAR_MAX })}
        />
        <fieldset>
          <legend>{t('links')}</legend>
          <p>{t('linksHint', { max: MAX_SOCIAL_LINKS })}</p>
          {links.fields.map((field, i) => (
            <div
              key={field.id}
              role="group"
              aria-label={t('linkGroup', { n: i + 1 })}
              className="mb-4 border-b pb-4"
            >
              <TextField name={`links.${i}.network`} spellCheck={false} autoCapitalize="off" />
              <TextField name={`links.${i}.url`} type="url" inputMode="url" spellCheck={false} />
              <button
                type="button"
                onClick={() => links.remove(i)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('removeLink', { n: i + 1 })}
              </button>
            </div>
          ))}
          {links.fields.length < MAX_SOCIAL_LINKS ? (
            <button
              type="button"
              onClick={() => links.append({ network: '', url: '' })}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('addLink')}
            </button>
          ) : null}
        </fieldset>
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
