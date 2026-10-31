'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreateSubprocessor,
  adminUpdateSubprocessor,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { SubprocessorDTO } from '@/lib/api/generated/model';
import {
  AdminCreateSubprocessorBody,
  AdminUpdateSubprocessorBody,
} from '@/lib/api/generated/zod/kvkk/kvkk.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { ToggleSection } from '../../components/toggle-section';
import { joinTokens, tokenListField } from '../forms';

/**
 * Alt işleyen envanteri (`adminListSubprocessors`, `adminCreateSubprocessor`, `adminUpdateSubprocessor`; 02 §16.5;
 * DPO düzenler, pad okur). Kayıt silinmez: emekliye ayrılır (`active = false`). Yurt dışındaki işleyen "yurt içi"
 * aktarım olamaz (KVKK md. 9; Go 422); aynı ad 409 `kvkk.duplicate_subprocessor`. Kişi verisi yok.
 */
const C = AdminCreateSubprocessorBody.shape;
const U = AdminUpdateSubprocessorBody.shape;
const MECHANISMS = C.transfer_mechanism.options;
const country = (schema: z.ZodString) => z.string().trim().toUpperCase().pipe(schema);

function useMechanismOptions() {
  const t = useTranslations('admin.privacy.subprocessors.mechanisms');
  return MECHANISMS.map((value) => ({ value, label: t(value) }));
}

export function SubprocessorList({
  items,
  canManage,
}: {
  items: readonly SubprocessorDTO[];
  canManage: boolean;
}) {
  const t = useTranslations('admin.privacy.subprocessors');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {items.map((s) => (
          <CardListItem key={s.subprocessor_id}>
            <Subprocessor
              item={s}
              canManage={canManage}
              onUpdated={() => {
                setNotice(t('updated', { name: s.name }));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
    </>
  );
}

function Subprocessor({
  item: s,
  canManage,
  onUpdated,
}: {
  item: SubprocessorDTO;
  canManage: boolean;
  onUpdated: () => void;
}) {
  const t = useTranslations('admin.privacy.subprocessors');
  const version = useEtagVersion(s.etag);
  return (
    <article aria-labelledby={`sub-${s.subprocessor_id}`}>
      <h2 id={`sub-${s.subprocessor_id}`}>
        {s.name} · {s.active ? t('active') : t('retired')}
      </h2>
      <DescriptionList>
        <dt>{t('service')}</dt>
        <dd>{s.service}</dd>
        <dt>{t('categories')}</dt>
        <dd>{s.data_categories.join(', ')}</dd>
        <dt>{t('location')}</dt>
        <dd>
          {s.region} · {s.country_code}
        </dd>
        <dt>{t('mechanism')}</dt>
        <dd>{t(`mechanisms.${s.transfer_mechanism}`)}</dd>
        <dt>{t('contractSignedAt')}</dt>
        <dd>{s.contract_signed_at ?? t('none')}</dd>
        <dt>{t('authorityNotifiedAt')}</dt>
        <dd>{s.authority_notified_at ?? t('none')}</dd>
        {s.notes ? (
          <>
            <dt>{t('notes')}</dt>
            <dd>{s.notes}</dd>
          </>
        ) : null}
      </DescriptionList>
      {canManage ? (
        <Fragment key={version.generation}>
          <StaleNotice stale={version.stale} />
          <ToggleSection label={t('edit')}>
            {(close) => (
              <UpdateForm
                item={s}
                version={version}
                onCancel={close}
                onDone={() => {
                  close();
                  onUpdated();
                }}
              />
            )}
          </ToggleSection>
        </Fragment>
      ) : null}
    </article>
  );
}

const updateSchema = z.object({
  name: filled(U.name.unwrap()),
  service: filled(U.service.unwrap()),
  data_categories: tokenListField(U.data_categories.unwrap()),
  region: filled(U.region.unwrap()),
  country_code: country(U.country_code.unwrap()),
  transfer_mechanism: U.transfer_mechanism.unwrap(),
  contract_signed_at: blankAsUndefined(U.contract_signed_at),
  authority_notified_at: blankAsUndefined(U.authority_notified_at),
  notes: U.notes,
  active: z.boolean(),
});

function UpdateForm({
  item: s,
  version,
  onCancel,
  onDone,
}: {
  item: SubprocessorDTO;
  version: EtagVersion;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.subprocessors');
  const mechanisms = useMechanismOptions();
  const guard = useStepUpGuard();
  const form = useApiForm(updateSchema, {
    name: s.name,
    service: s.service,
    data_categories: joinTokens(s.data_categories),
    region: s.region,
    country_code: s.country_code,
    transfer_mechanism: s.transfer_mechanism,
    contract_signed_at: s.contract_signed_at ?? '',
    authority_notified_at: s.authority_notified_at ?? '',
    notes: s.notes ?? '',
    active: s.active,
  });
  return (
    <ApiForm
      id={`sub-edit-${s.subprocessor_id}`}
      form={form}
      labels={{
        name: t('name'),
        service: t('service'),
        data_categories: t('categories'),
        region: t('region'),
        country_code: t('countryCode'),
        transfer_mechanism: t('mechanism'),
        contract_signed_at: t('contractSignedAt'),
        authority_notified_at: t('authorityNotifiedAt'),
        notes: t('notes'),
        active: t('isActive'),
      }}
      submit={(values) =>
        guard(async () => {
          const body = dirtyValues(values, form.formState.dirtyFields);
          return okData(
            await version.send((headers) =>
              adminUpdateSubprocessor(s.subprocessor_id, body, { headers }),
            ),
          );
        })
      }
      onSuccess={onDone}
    >
      <Fields mechanisms={mechanisms} />
      <CheckboxField name="active" hint={t('activeHint')} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

function Fields({ mechanisms }: { mechanisms: readonly { value: string; label: string }[] }) {
  const t = useTranslations('admin.privacy.subprocessors');
  return (
    <>
      <TextField name="name" autoComplete="off" required />
      <TextField name="service" hint={t('serviceHint')} autoComplete="off" required />
      <TextField
        name="data_categories"
        hint={t('categoriesHint')}
        autoComplete="off"
        spellCheck={false}
        required
      />
      <TextField name="region" hint={t('regionHint')} autoComplete="off" required />
      <TextField
        name="country_code"
        hint={t('countryCodeHint')}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
      />
      <SelectField
        name="transfer_mechanism"
        options={mechanisms}
        hint={t('mechanismHint')}
        required
      />
      <TextField name="contract_signed_at" type="date" />
      <TextField name="authority_notified_at" type="date" hint={t('authorityNotifiedAtHint')} />
      <TextAreaField name="notes" rows={3} />
    </>
  );
}

const createSchema = z.object({
  name: filled(C.name),
  service: filled(C.service),
  data_categories: tokenListField(C.data_categories),
  region: filled(C.region),
  country_code: country(C.country_code),
  transfer_mechanism: C.transfer_mechanism,
  contract_signed_at: blankAsUndefined(C.contract_signed_at),
  authority_notified_at: blankAsUndefined(C.authority_notified_at),
  notes: blankAsUndefined(C.notes),
});

export function SubprocessorCreateForm() {
  const t = useTranslations('admin.privacy.subprocessors');
  const mechanisms = useMechanismOptions();
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState(false);
  const form = useApiForm(createSchema, {
    name: '',
    service: '',
    data_categories: '',
    region: '',
    country_code: 'TR',
    transfer_mechanism: 'domestic',
    contract_signed_at: '',
    authority_notified_at: '',
    notes: '',
  });
  return (
    <SectionCard aria-labelledby="admin-sub-create-title">
      <h2 id="admin-sub-create-title">{t('createTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created') : null}
      </p>
      <ApiForm
        id="admin-sub-create"
        form={form}
        labels={{
          name: t('name'),
          service: t('service'),
          data_categories: t('categories'),
          region: t('region'),
          country_code: t('countryCode'),
          transfer_mechanism: t('mechanism'),
          contract_signed_at: t('contractSignedAt'),
          authority_notified_at: t('authorityNotifiedAt'),
          notes: t('notes'),
        }}
        submit={(body) =>
          guard(async () =>
            okData(await adminCreateSubprocessor(body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={() => {
          idempotency.reset();
          setCreated(true);
          form.reset();
          router.refresh();
        }}
      >
        <Fields mechanisms={mechanisms} />
        <SubmitButton>{t('createSubmit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
