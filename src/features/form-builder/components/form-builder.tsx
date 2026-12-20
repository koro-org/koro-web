'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useId, useMemo, useState } from 'react';
import { type Control, useFieldArray, useFormState, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm, fieldErrorKey, fieldId } from '@/components/forms/api-form';
import {
  CheckboxField,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { ActionBar } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { isFormFieldType } from '@/features/registration/field-types';
import { useRouter } from '@/i18n/navigation';
import { publishEventForm, putEventFormDraft } from '@/lib/api/generated/endpoints/events/events';
import type { EventFormDraftDTO, FormLintReportDTO, FormSchema } from '@/lib/api/generated/model';
import { PublishEventFormBody } from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';
import type messages from '@/messages/tr.json';

import {
  type BuilderField,
  type BuilderValues,
  builderSchema,
  CONSENT_PURPOSES,
  FORM_FIELD_TYPES,
  MAX_FIELDS,
  MAX_OPTIONS,
  newField,
  newOption,
  SELECTABLE,
  toBuilderValues,
  toDraftSchema,
  VALIDATION_KEYS,
} from '../model';

/**
 * Etkinlik kayıt formu oluşturucu (WEB-010; stilsiz). Taslak (`getEventFormDraft` / `putEventFormDraft`, `If-Match`)
 * serbestçe düzenlenir; her kayıt Go'nun KVKK lint önizlemesini döndürür. Yayın (`publishEventForm`) taslağı
 * **değişmez yeni sürüm** yapar: yayımlanmış sürüm düzenlenmez, değişiklik bir sonraki sürümdür. Özel nitelikli
 * (`warn_special`) ya da kimlik (`review_identifier`) alanı gerekçeli onay ister; `blocked` alan yayımlanamaz.
 * Kaydedilmemiş değişiklik varken yayın kapalıdır (yayımlanan, sunucudaki taslaktır).
 */
export function FormBuilder({
  eventId,
  draft,
  published,
  etag,
  locked,
}: {
  eventId: string;
  draft: EventFormDraftDTO;
  /** Güncel yayımlanmış sürüm (`getEventForm`); yoksa `null`. */
  published: FormSchema | null;
  etag?: string;
  /** Etkinlik iptal edildi ya da bitti: form değişmez (Go 409). */
  locked: boolean;
}) {
  const t = useTranslations('formBuilder');
  const version = useEtagVersion(etag);
  if (locked) return <p>{t('locked')}</p>;
  return (
    // Yeni sürüm yayımlanınca da yeniden kurulur: yayımlanan alanların anahtarları kilitlenir.
    <Fragment key={`${version.generation}-${draft.current_version_no ?? 0}`}>
      <StaleNotice stale={version.stale} />
      <BuilderEditor eventId={eventId} draft={draft} published={published} version={version} />
    </Fragment>
  );
}

const ADD_TYPES = FORM_FIELD_TYPES;

function BuilderEditor({
  eventId,
  draft,
  published,
  version,
}: {
  eventId: string;
  draft: EventFormDraftDTO;
  published: FormSchema | null;
  version: EtagVersion;
}) {
  const t = useTranslations('formBuilder');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);

  const defaults = useMemo(
    () => toBuilderValues(draft.draft_schema, published),
    [draft.draft_schema, published],
  );
  const [{ lint, savedFields }, setReport] = useState({
    lint: draft.lint_report,
    savedFields: defaults.draft_schema.fields,
  });
  const form = useApiForm(builderSchema, defaults);
  const fields = useFieldArray({ control: form.control, name: 'draft_schema.fields' });
  const values = useWatch({ control: form.control, name: 'draft_schema.fields' }) ?? [];
  const [addType, setAddType] = useState<string>(ADD_TYPES[0] ?? 'short_text');
  const addId = useId();

  const labels = useBuilderLabels(values);

  return (
    <>
      <section aria-labelledby="form-builder-title">
        <h2 id="form-builder-title">{t('draftTitle')}</h2>
        <p>
          {draft.current_version_no
            ? t('currentVersion', { version: draft.current_version_no })
            : t('noVersion')}
        </p>
        <p>{t('versionNote')}</p>
        <SavedStatus saved={saved && !form.formState.isDirty} />
        <ApiForm
          id="form-builder"
          form={form}
          labels={labels}
          submit={(data) =>
            guard(async () => {
              setSaved(false);
              const body = { draft_schema: toDraftSchema(data as BuilderValues) };
              return okData(
                await version.send((headers) => putEventFormDraft(eventId, body, { headers })),
              );
            })
          }
          onSuccess={(result) => {
            const next = toBuilderValues(result.draft_schema, published);
            setReport({ lint: result.lint_report, savedFields: next.draft_schema.fields });
            form.reset(next);
            setSaved(true);
            router.refresh();
          }}
        >
          <TextAreaField name="draft_schema.description.tr" rows={2} hint={t('htmlHint')} />
          <details
            className="mb-4"
            open={Boolean(
              defaults.draft_schema.description.en ||
              form.formState.errors.draft_schema?.description?.en,
            )}
          >
            <summary className="cursor-pointer py-2 font-medium">{t('englishDescription')}</summary>
            <TextAreaField name="draft_schema.description.en" rows={2} />
          </details>
          {fields.fields.length === 0 ? <p>{t('noFields')}</p> : null}
          <ol className="mb-4 flex list-none flex-col gap-3 p-0 [&_input]:scroll-mb-24 [&_button]:scroll-mb-24 [&_textarea]:scroll-mb-24 [&>li]:rounded-lg [&>li]:border [&>li]:bg-card [&>li]:p-4">
            {fields.fields.map((item, index) => (
              <li key={item.id}>
                <FieldEditor
                  control={form.control}
                  index={index}
                  field={values[index] ?? (item as unknown as BuilderField)}
                  last={index === fields.fields.length - 1}
                  onMove={(to) => fields.move(index, to)}
                  onRemove={() => fields.remove(index)}
                />
              </li>
            ))}
          </ol>
          {fields.fields.length < MAX_FIELDS ? (
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={addId} className={fieldClasses.label}>
                  {t('addType')}
                </label>
                <select
                  id={addId}
                  value={addType}
                  onChange={(e) => setAddType(e.target.value)}
                  className={cn(fieldClasses.control, 'w-auto max-w-full')}
                >
                  {ADD_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`types.${type}`)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isFormFieldType(addType)) return;
                  fields.append(
                    newField(addType, [
                      ...values.map((f) => f.key),
                      ...(published?.fields?.map((f) => f.key) ?? []),
                    ]),
                    { focusName: `draft_schema.fields.${fields.fields.length}.label.tr` },
                  );
                }}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('addField')}
              </button>
            </div>
          ) : (
            <p>{t('maxFields', { max: MAX_FIELDS })}</p>
          )}
          <div className="sticky bottom-0 z-10 bg-background py-2">
            <SubmitButton>{t('save')}</SubmitButton>
          </div>
        </ApiForm>
      </section>
      <LintReport lint={lint} fields={savedFields} />
      <PublishForm eventId={eventId} lint={lint} control={form.control} />
    </>
  );
}

type PartKey = keyof (typeof messages)['formBuilder']['parts'];

/** ApiForm etiketleri: görünen her girdinin adı + alanın kendisi (Go'nun alan düzeyindeki hatası oraya bağlanır). */
function useBuilderLabels(fields: readonly BuilderField[]): Record<string, string> {
  const t = useTranslations('formBuilder');
  const labels: Record<string, string> = {
    'draft_schema.description.tr': t('descriptionTr'),
    'draft_schema.description.en': t('descriptionEn'),
  };
  fields.forEach((f, i) => {
    const n = i + 1;
    const p = `draft_schema.fields.${i}`;
    const part = (key: PartKey) => t('part', { n, part: t(`parts.${key}`) });
    labels[p] = t('fieldN', { n });
    if (!f.editable) return;
    labels[`${p}.key`] = part('labelTr');
    labels[`${p}.label.tr`] = part('labelTr');
    labels[`${p}.label.en`] = part('labelEn');
    labels[`${p}.help.tr`] = part('helpTr');
    labels[`${p}.help.en`] = part('helpEn');
    labels[`${p}.purpose.tr`] = part('purposeTr');
    labels[`${p}.purpose.en`] = part('purposeEn');
    labels[`${p}.required`] = part('required');
    labels[`${p}.consent_purpose`] = part('consentPurpose');
    f.options.forEach((_, j) => {
      const o = `${p}.options.${j}`;
      const optionPart = (key: PartKey) =>
        t('optionPart', { n, m: j + 1, part: t(`parts.${key}`) });
      labels[`${o}.value`] = optionPart('optionLabelTr');
      labels[`${o}.label.tr`] = optionPart('optionLabelTr');
      labels[`${o}.label.en`] = optionPart('optionLabelEn');
      labels[`${o}.deleted`] = optionPart('optionDeleted');
    });
    if (isFormFieldType(f.type)) {
      for (const key of VALIDATION_KEYS[f.type]) {
        labels[`${p}.validation.${key}`] = part(key);
      }
    }
  });
  return labels;
}

/** Alanın alt grubu (seçenekler, kurallar): çerçevesiz, başlığı kalın. */
const groupClassName = 'mx-0 my-4 min-w-0 border-0 p-0';
const groupLegendClassName = 'mb-3 p-0 text-sm font-semibold';

function FieldEditor({
  control,
  index,
  field,
  last,
  onMove,
  onRemove,
}: {
  control: Control<BuilderValues>;
  index: number;
  field: BuilderField;
  last: boolean;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('formBuilder');
  const p = `draft_schema.fields.${index}` as const;
  const typeLabel = isFormFieldType(field.type) ? t(`types.${field.type}`) : field.type;
  const legendId = `${fieldId('form-builder', p)}-legend`;
  return (
    // Çerçeve listenin öğesindedir; iç gruplar çerçevesiz (iç içe dört çerçeve 360 px'te girdiyi 192 px'e daraltıyordu).
    <fieldset
      id={fieldId('form-builder', p)}
      tabIndex={-1}
      aria-labelledby={legendId}
      className="m-0 min-w-0 border-0 p-0"
    >
      <legend id={legendId} className="mb-3 p-0 panel-baslik-3">
        {t('fieldLegend', { n: index + 1, type: typeLabel })}
      </legend>
      {!field.editable || !isFormFieldType(field.type) ? (
        <p>{t('unknownType', { type: field.type })}</p>
      ) : (
        <KnownFieldInputs control={control} index={index} field={field} type={field.type} />
      )}
      <ActionBar className="mb-0">
        {index > 0 ? (
          <button
            type="button"
            onClick={() => onMove(index - 1)}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('moveUp', { n: index + 1 })}
          </button>
        ) : null}
        {!last ? (
          <button
            type="button"
            onClick={() => onMove(index + 1)}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('moveDown', { n: index + 1 })}
          </button>
        ) : null}
        <button type="button" onClick={onRemove} className={buttonVariants({ variant: 'outline' })}>
          {t('removeField', { n: index + 1 })}
        </button>
      </ActionBar>
    </fieldset>
  );
}

function KnownFieldInputs({
  control,
  index,
  field,
  type,
}: {
  control: Control<BuilderValues>;
  index: number;
  field: BuilderField;
  type: (typeof FORM_FIELD_TYPES)[number];
}) {
  const t = useTranslations('formBuilder');
  const p = `draft_schema.fields.${index}`;
  const { errors } = useFormState({ control });
  const [translated] = useState(() =>
    Boolean(
      field.label.en || field.help.en || field.purpose.en || field.options.some((o) => o.label.en),
    ),
  );
  const englishError = [
    'label.en',
    'help.en',
    'purpose.en',
    ...field.options.map((_, j) => `options.${j}.label.en`),
  ].some((name) => fieldErrorKey(errors, `${p}.${name}`));
  return (
    <>
      <div id={fieldId('form-builder', `${p}.key`)} tabIndex={-1}>
        <TextField name={`${p}.label.tr`} required={type !== 'consent'} />
      </div>
      <TextAreaField name={`${p}.help.tr`} rows={2} />
      <TextField name={`${p}.purpose.tr`} hint={t('purposeHint')} />
      {type === 'consent' ? (
        <>
          <p>{t('consentNote')}</p>
          <SelectField
            name={`${p}.consent_purpose`}
            options={CONSENT_PURPOSES.map((value) => ({
              value,
              label: t(`consentPurposes.${value}`),
            }))}
            required
          />
        </>
      ) : (
        <CheckboxField name={`${p}.required`} />
      )}
      {SELECTABLE.includes(type) ? <OptionsEditor control={control} index={index} /> : null}
      <details className="mb-3" open={translated || englishError}>
        <summary className="cursor-pointer py-2 font-medium">
          {t('english', { n: index + 1 })}
        </summary>
        <TextField name={`${p}.label.en`} />
        <TextAreaField name={`${p}.help.en`} rows={2} />
        <TextField name={`${p}.purpose.en`} />
        {field.options.map((o, j) => (
          <TextField key={o.value} name={`${p}.options.${j}.label.en`} />
        ))}
      </details>
      <ValidationInputs index={index} type={type} />
    </>
  );
}

function OptionsEditor({ control, index }: { control: Control<BuilderValues>; index: number }) {
  const t = useTranslations('formBuilder');
  const name = `draft_schema.fields.${index}.options` as const;
  const options = useFieldArray({ control, name });
  const current = useWatch({ control, name }) ?? [];
  return (
    <fieldset className={groupClassName}>
      <legend className={groupLegendClassName}>{t('options', { n: index + 1 })}</legend>
      {options.fields.length === 0 ? <p>{t('noOptions')}</p> : null}
      {current.some((o) => o.existing) ? <p>{t('optionDeletedHint')}</p> : null}
      {options.fields.map((item, j) => {
        const option = current[j];
        const o = `${name}.${j}`;
        return (
          <div
            key={item.id}
            id={fieldId('form-builder', `${o}.value`)}
            tabIndex={-1}
            role="group"
            aria-label={t('optionN', { n: j + 1 })}
            className="mb-4 border-b pb-4"
          >
            <TextField name={`${o}.label.tr`} required />
            {option?.existing ? (
              <CheckboxField name={`${o}.deleted`} />
            ) : (
              <button
                type="button"
                onClick={() => options.remove(j)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('removeOption', { n: j + 1 })}
              </button>
            )}
          </div>
        );
      })}
      {options.fields.length < MAX_OPTIONS ? (
        <button
          type="button"
          onClick={() =>
            options.append(newOption(current.map((x) => x.value)), {
              focusName: `${name}.${options.fields.length}.label.tr`,
            })
          }
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('addOption')}
        </button>
      ) : null}
    </fieldset>
  );
}

function ValidationInputs({
  index,
  type,
}: {
  index: number;
  type: (typeof FORM_FIELD_TYPES)[number];
}) {
  const t = useTranslations('formBuilder');
  const keys = VALIDATION_KEYS[type] as readonly string[];
  if (keys.length === 0) return null;
  const p = `draft_schema.fields.${index}.validation`;
  return (
    <fieldset className={groupClassName}>
      <legend className={groupLegendClassName}>{t('validation', { n: index + 1 })}</legend>
      {keys.map((key) => {
        const name = `${p}.${key}`;
        if (key === 'integer') return <CheckboxField key={key} name={name} />;
        if (key === 'allowed_hosts') {
          return <TextAreaField key={key} name={name} rows={3} hint={t('hostsHint')} />;
        }
        if (key === 'min_date' || key === 'max_date') {
          return <TextField key={key} name={name} type="date" />;
        }
        if (key === 'pattern') {
          return <TextField key={key} name={name} spellCheck={false} hint={t('patternHint')} />;
        }
        return <TextField key={key} name={name} type="number" inputMode="decimal" step="any" />;
      })}
    </fieldset>
  );
}

/** Go'nun KVKK lint önizlemesi (kural açıklamaları Go'nun Türkçe metnidir). */
function LintReport({
  lint,
  fields,
}: {
  lint: FormLintReportDTO;
  fields: readonly BuilderField[];
}) {
  const t = useTranslations('formBuilder.lint');
  const name = useTranslations('formBuilder');
  function label(key?: string) {
    if (!key) return t('formDescription');
    const index = fields.findIndex((f) => f.key === key);
    return index < 0
      ? t('unknownField')
      : fields[index]?.label.tr || name('fieldN', { n: index + 1 });
  }
  const groups = [
    ['blocked', lint.blocked],
    ['warnSpecial', lint.warn_special],
    ['reviewIdentifier', lint.review_identifier],
  ] as const;
  const empty = groups.every(([, hits]) => hits.length === 0);
  return (
    <section aria-labelledby="form-lint-title">
      <h2 id="form-lint-title">{t('title')}</h2>
      {empty ? <p>{t('clean')}</p> : null}
      {groups.map(([key, hits]) =>
        hits.length > 0 ? (
          <Fragment key={key}>
            <h3>{t(key)}</h3>
            <p>{t(`${key}Note`)}</p>
            <ul>
              {hits.map((hit) => (
                <li key={`${hit.rule_id}-${hit.field_key}`}>
                  <strong>{label(hit.field_key)}</strong> · {hit.description_tr}
                </li>
              ))}
            </ul>
          </Fragment>
        ) : null,
      )}
    </section>
  );
}

const publishSchema = z.object({
  lint_override_reason: blankAsUndefined(PublishEventFormBody.shape.lint_override_reason),
});

function PublishForm({
  eventId,
  lint,
  control,
}: {
  eventId: string;
  lint: FormLintReportDTO;
  control: Control<BuilderValues>;
}) {
  const t = useTranslations('formBuilder.publish');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const { isDirty } = useFormState({ control });
  const [published, setPublished] = useState<number>();
  const form = useApiForm(publishSchema, { lint_override_reason: '' });
  const needsReason = lint.warn_special.length > 0 || lint.review_identifier.length > 0;
  return (
    <section className="border-t pt-4" aria-labelledby="form-publish-title">
      <h2 id="form-publish-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {published ? t('done', { version: published }) : null}
      </p>
      {lint.blocked.length > 0 ? (
        <p>{t('blocked')}</p>
      ) : isDirty ? (
        <p>{t('unsaved')}</p>
      ) : (
        <ApiForm
          id="form-publish"
          form={form}
          labels={{ lint_override_reason: t('reason') }}
          submit={(body) =>
            guard(async () => {
              setPublished(undefined);
              return okData(
                await publishEventForm(eventId, body, { headers: idempotency.headers(body) }),
              );
            })
          }
          onSuccess={(version) => {
            idempotency.reset();
            form.reset({ lint_override_reason: '' });
            setPublished(version.version_no);
            router.refresh();
          }}
        >
          {needsReason ? (
            <TextAreaField name="lint_override_reason" rows={3} hint={t('reasonHint')} required />
          ) : null}
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      )}
    </section>
  );
}
