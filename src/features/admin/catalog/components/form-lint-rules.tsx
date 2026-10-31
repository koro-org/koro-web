'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  RadioGroup,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreateFormLintRule,
  adminUpdateFormLintRule,
} from '@/lib/api/generated/endpoints/events/events';
import type { FormLintRuleDTO } from '@/lib/api/generated/model';
import {
  AdminCreateFormLintRuleBody,
  AdminUpdateFormLintRuleBody,
} from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { ToggleSection } from '../../components/toggle-section';

/**
 * Kayıt formu KVKK denetim kuralları (`adminListFormLintRules`; 03 §5.6 `events.lint_rule.manage`: DPO + pad; WEB-015).
 * Kural, kulübün etkinlik formundaki alan metnine (küçük harf, aksansız: "saglik") uygulanan bir RE2 ifadesidir; sınıfı
 * ne olacağını söyler (engelle / özel nitelikli uyarısı / kimlik numarası incelemesi). Derlenmeyen ya da boş metni
 * eşleyen ifade 422. Kurallar silinmez: "etkin" kaldırılırsa emekli olur.
 */
const C = AdminCreateFormLintRuleBody.shape;
const U = AdminUpdateFormLintRuleBody.shape;
const CLASSES = C.class.options;

function useClassOptions() {
  const t = useTranslations('admin.lintRules');
  return CLASSES.map((value) => ({
    value,
    label: t(`classes.${value}`),
    description: t(`classDescriptions.${value}`),
  }));
}

export function LintRuleList({ rules }: { rules: readonly FormLintRuleDTO[] }) {
  const t = useTranslations('admin.lintRules');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {rules.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {rules.map((rule) => (
          <CardListItem key={rule.rule_id}>
            <p>
              <code>{rule.pattern}</code> · {t(`classes.${rule.class}`)} ·{' '}
              {rule.active ? t('active') : t('retired')}
            </p>
            <p>{rule.description_tr}</p>
            <ToggleSection label={t('edit')}>
              {(close) => (
                <UpdateRuleForm
                  rule={rule}
                  onCancel={close}
                  onDone={() => {
                    setNotice(t('updated'));
                    close();
                    router.refresh();
                  }}
                />
              )}
            </ToggleSection>
          </CardListItem>
        ))}
      </CardList>
    </>
  );
}

const updateSchema = z.object({
  pattern: filled(U.pattern.unwrap()),
  class: U.class.unwrap(),
  description_tr: filled(U.description_tr.unwrap()),
  active: z.boolean(),
});

function UpdateRuleForm({
  rule,
  onCancel,
  onDone,
}: {
  rule: FormLintRuleDTO;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.lintRules');
  const classes = useClassOptions();
  const guard = useStepUpGuard();
  const form = useApiForm(updateSchema, {
    pattern: rule.pattern,
    class: rule.class,
    description_tr: rule.description_tr,
    active: rule.active,
  });
  return (
    <ApiForm
      id={`lint-rule-${rule.rule_id}`}
      form={form}
      labels={{
        pattern: t('pattern'),
        class: t('class'),
        description_tr: t('description'),
        active: t('isActive'),
      }}
      submit={(values) =>
        guard(async () =>
          okData(
            await adminUpdateFormLintRule(
              rule.rule_id,
              dirtyValues(values, form.formState.dirtyFields),
            ),
          ),
        )
      }
      onSuccess={onDone}
    >
      <TextField name="pattern" hint={t('patternHint')} spellCheck={false} required />
      <RadioGroup name="class" options={classes} required />
      <TextAreaField name="description_tr" rows={2} required />
      <CheckboxField name="active" hint={t('activeHint')} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

const createSchema = z.object({
  pattern: filled(C.pattern),
  class: C.class,
  description_tr: filled(C.description_tr),
});

export function CreateRuleForm() {
  const t = useTranslations('admin.lintRules');
  const classes = useClassOptions();
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState(false);
  const form = useApiForm(createSchema, { pattern: '', description_tr: '' });
  return (
    <SectionCard aria-labelledby="admin-create-lint-rule-title">
      <h2 id="admin-create-lint-rule-title">{t('createTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created') : null}
      </p>
      <ApiForm
        id="admin-create-lint-rule"
        form={form}
        labels={{ pattern: t('pattern'), class: t('class'), description_tr: t('description') }}
        submit={(body) =>
          guard(async () =>
            okData(await adminCreateFormLintRule(body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={() => {
          idempotency.reset();
          setCreated(true);
          form.reset();
          router.refresh();
        }}
      >
        <TextField name="pattern" hint={t('patternHint')} spellCheck={false} required />
        <RadioGroup name="class" options={classes} required />
        <TextAreaField name="description_tr" hint={t('descriptionHint')} rows={2} required />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
