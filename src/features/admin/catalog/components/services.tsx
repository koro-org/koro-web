'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreateService,
  adminUpdateService,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import type { CatalogServiceDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatRateBp } from '@/lib/money';

import { ToggleSection } from '../../components/toggle-section';
import { useEnumLabel } from '../../components/use-enum-label';
import {
  createServiceBody,
  createServiceSchema,
  FULFILLMENT_TYPES,
  SERVICE_CATEGORIES,
  serviceDefaults,
  updateServiceBody,
  updateServiceSchema,
  VAT_CLASSES,
} from '../service-model';

/**
 * Satılabilecek hizmet türleri (`listServices` yönetim görünümü + `adminCreateService`/`adminUpdateService`; 03 §5.14,
 * k23; WEB-015). Satır: kod, ad, kategori, teslim türü, KDV profili (oran baz puandan biçimlenir, hesap yok), müşavir
 * onayı, etkinlik. Teklifler yalnız müşavir onaylı hizmette satışa çıkar. Kod çakışması 409
 * `catalog.service_code_taken`; KDV profili değişince onay düşer (aynı istekte yeniden onaylanmadıkça).
 */
export function ServiceList({
  services,
  canReview,
}: {
  services: readonly CatalogServiceDTO[];
  /** Mali müşavir onayı alanları (yalnız finans yöneticisi; ipucu). */
  canReview: boolean;
}) {
  const t = useTranslations('admin.services');
  const label = useEnumLabel();
  const format = useFormatter();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {services.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {services.map((s) => (
          <CardListItem key={s.service_id}>
            <article aria-labelledby={`service-${s.service_id}`}>
              <h2 id={`service-${s.service_id}`}>
                {s.name} (<code>{s.code}</code>)
              </h2>
              <DescriptionList>
                <dt>{t('category')}</dt>
                <dd>{label('purchases.categories', s.category)}</dd>
                <dt>{t('fulfillment')}</dt>
                <dd>{label('admin.services.fulfillmentTypes', s.fulfillment_type)}</dd>
                <dt>{t('vat')}</dt>
                <dd>
                  {formatRateBp(s.default_vat_rate_bp)}
                  {s.vat_class ? ` · ${label('admin.services.vatClasses', s.vat_class)}` : null}
                  {s.vat_exemption_code ? ` · ${s.vat_exemption_code}` : null}
                  {s.vat_withholding_code
                    ? ` · ${t('withholding', {
                        code: s.vat_withholding_code,
                        num: s.vat_withholding_num ?? 0,
                        den: s.vat_withholding_den ?? 0,
                      })}`
                    : null}
                </dd>
                <dt>{t('accounting')}</dt>
                <dd>
                  {s.accounting_reviewed_at
                    ? t('reviewedAt', {
                        date: format.dateTime(new Date(s.accounting_reviewed_at), {
                          dateStyle: 'medium',
                        }),
                      })
                    : t('notReviewed')}
                  {s.accounting_reviewed_ref ? ` · ${s.accounting_reviewed_ref}` : null}
                </dd>
                <dt>{t('active')}</dt>
                <dd>{s.active === false ? t('no') : t('yes')}</dd>
              </DescriptionList>
              <ToggleSection label={t('edit')}>
                {(close) => (
                  <UpdateServiceForm
                    service={s}
                    canReview={canReview}
                    onCancel={close}
                    onDone={() => {
                      setNotice(t('updated', { name: s.name }));
                      close();
                      router.refresh();
                    }}
                  />
                )}
              </ToggleSection>
            </article>
          </CardListItem>
        ))}
      </CardList>
    </>
  );
}

function useServiceLabels(withCode: boolean) {
  const t = useTranslations('admin.services.form');
  return {
    ...(withCode ? { code: t('code'), fulfillment_type: t('fulfillment') } : {}),
    name: t('name'),
    category: t('category'),
    description: t('description'),
    invoice_description: t('invoiceDescription'),
    default_vat_rate_bp: t('vatRate'),
    vat_class: t('vatClass'),
    vat_exemption_code: t('vatExemption'),
    vat_withholding_code: t('withholdingCode'),
    vat_withholding_num: t('withholdingNum'),
    vat_withholding_den: t('withholdingDen'),
    entitlement_template: t('template'),
    active: t('active'),
    accounting_reviewed: t('reviewed'),
    accounting_reviewed_ref: t('reviewedRef'),
  };
}

/** Ortak alanlar (`ApiForm` içinde); kod ve teslim türü yalnız yeni hizmette (sonradan değişmez). */
function ServiceFields({ creating, canReview }: { creating: boolean; canReview: boolean }) {
  const t = useTranslations('admin.services.form');
  const tCategories = useTranslations('purchases.categories');
  const label = useEnumLabel();
  return (
    <>
      {creating ? (
        <>
          <TextField
            name="code"
            hint={t('codeHint')}
            autoCapitalize="off"
            spellCheck={false}
            required
          />
          <RadioGroup
            name="fulfillment_type"
            options={FULFILLMENT_TYPES.map((value) => ({
              value,
              label: label('admin.services.fulfillmentTypes', value),
            }))}
            required
          />
        </>
      ) : null}
      <TextField name="name" required />
      <SelectField
        name="category"
        empty={t('chooseCategory')}
        options={SERVICE_CATEGORIES.map((value) => ({ value, label: tCategories(value) }))}
        required
      />
      <TextAreaField name="description" rows={3} />
      <TextField name="invoice_description" hint={t('invoiceDescriptionHint')} />
      <TextField name="default_vat_rate_bp" inputMode="numeric" hint={t('vatRateHint')} />
      <SelectField
        name="vat_class"
        options={VAT_CLASSES.map((value) => ({
          value,
          label: label('admin.services.vatClasses', value),
        }))}
      />
      <TextField name="vat_exemption_code" spellCheck={false} />
      <TextField name="vat_withholding_code" spellCheck={false} />
      <TextField name="vat_withholding_num" inputMode="numeric" />
      <TextField name="vat_withholding_den" inputMode="numeric" />
      <TextAreaField name="entitlement_template" hint={t('templateHint')} rows={3} />
      <CheckboxField name="active" hint={t('activeHint')} />
      {canReview ? (
        <>
          <CheckboxField name="accounting_reviewed" hint={t('reviewedHint')} />
          <TextField name="accounting_reviewed_ref" />
        </>
      ) : (
        <p>{t('reviewFinanceOnly')}</p>
      )}
    </>
  );
}

function UpdateServiceForm({
  service,
  canReview,
  onCancel,
  onDone,
}: {
  service: CatalogServiceDTO;
  canReview: boolean;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.services.form');
  const guard = useStepUpGuard();
  const labels = useServiceLabels(false);
  const form = useApiForm(updateServiceSchema, serviceDefaults(service));
  return (
    <ApiForm
      id={`service-edit-${service.service_id}`}
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () => {
          const body = updateServiceBody(values, form.formState.dirtyFields, canReview);
          return okData(await adminUpdateService(service.service_id, body));
        })
      }
      onSuccess={onDone}
    >
      <ServiceFields creating={false} canReview={canReview} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

export function CreateServiceForm({ canReview }: { canReview: boolean }) {
  const t = useTranslations('admin.services.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const labels = useServiceLabels(true);
  const [created, setCreated] = useState<string>();
  const form = useApiForm(createServiceSchema, { code: '', ...serviceDefaults() });
  return (
    <SectionCard aria-labelledby="admin-create-service-title">
      <h2 id="admin-create-service-title">{t('createTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created', { name: created }) : null}
      </p>
      <ApiForm
        id="admin-create-service"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            const body = createServiceBody(values, canReview);
            return okData(await adminCreateService(body, { headers: idempotency.headers(body) }));
          })
        }
        onSuccess={(service) => {
          idempotency.reset();
          setCreated(service.name);
          form.reset();
          router.refresh();
        }}
      >
        <ServiceFields creating canReview={canReview} />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
