'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { cardSubheadingClassName } from '@/components/ui/card-list';
import { useListReturn } from '@/features/admin/components/list-return';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import { toZonedInput } from '@/features/events-manage/datetime';
import { useRouter } from '@/i18n/navigation';
import { adminCreateBreach, adminUpdateBreach } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { BreachDTO } from '@/lib/api/generated/model';
import {
  AdminCreateBreachBody,
  AdminUpdateBreachBody,
} from '@/lib/api/generated/zod/kvkk/kvkk.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import type { EtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { forwardBreachStatuses } from '../../deadlines';
import { instantField, joinTokens, KVKK_TIME_ZONE as TZ, tokenListField } from '../../forms';

/**
 * İhlal kaydı formları (03 §5.22 `kvkk.breach.manage`: DPO + pad; 02 §16.4). Başlıkta ve açıklamada **kişi adı
 * yazılmaz** (kural; ipucu). Zamanlar Türkiye saatinde girilir. Go kuralları: Kurul süresi tespit + 72 saat, veri
 * sorumlusu bildirimi tespit + 24 saat; tespit anı yalnız geriye alınabilir (süre uzamaz); bildirim zamanları bir kez
 * yazılır; durum yalnız ileri gider, "bildirildi" Kurul bildirim zamanını ister; kapanan kayıt değişmez (ayrı, açık
 * onaylı adım).
 */
const C = AdminCreateBreachBody.shape;
const U = AdminUpdateBreachBody.shape;

const estimate = (schema: z.ZodType<number, number>) =>
  blankAsUndefined(z.coerce.number().pipe(schema).optional());

const createSchema = z.object({
  title: filled(C.title),
  detected_at: instantField(true),
  data_categories: tokenListField(C.data_categories),
  affected_estimate: estimate(C.affected_estimate.unwrap()),
  description: filled(C.description),
  owner_user_id: C.owner_user_id,
});

export function BreachCreateForm({ me }: { me: string }) {
  const t = useTranslations('admin.privacy.breaches');
  const router = useRouter();
  const back = useListReturn(ADMIN_PATHS.breaches);
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(createSchema, {
    title: '',
    detected_at: '',
    data_categories: '',
    affected_estimate: '',
    description: '',
    owner_user_id: me,
  });
  return (
    <ApiForm
      id="admin-breach-create"
      form={form}
      labels={{
        title: t('titleField'),
        detected_at: t('detectedAt'),
        data_categories: t('categories'),
        affected_estimate: t('affectedEstimate'),
        description: t('description'),
        owner_user_id: t('owner'),
      }}
      submit={(body) =>
        guard(async () =>
          okData(await adminCreateBreach(body, { headers: idempotency.headers(body) })),
        )
      }
      onSuccess={() => {
        idempotency.reset();
        router.push(back.href);
      }}
    >
      <TextField name="title" hint={t('noNamesHint')} autoComplete="off" required />
      <TextField name="detected_at" type="datetime-local" hint={t('detectedAtHint')} required />
      <TextField
        name="data_categories"
        hint={t('categoriesHint')}
        autoComplete="off"
        spellCheck={false}
      />
      <TextField name="affected_estimate" inputMode="numeric" hint={t('affectedEstimateHint')} />
      <TextAreaField name="description" hint={t('noNamesHint')} rows={8} required />
      <TextField
        name="owner_user_id"
        hint={t('ownerHint')}
        autoComplete="off"
        spellCheck={false}
        required
      />
      <p className="text-sm text-muted-foreground">{t('alertNote')}</p>
      <SubmitButton>{t('createSubmit')}</SubmitButton>
    </ApiForm>
  );
}

const updateSchema = z.object({
  title: filled(U.title.unwrap()),
  description: filled(U.description.unwrap()),
  data_categories: tokenListField(U.data_categories.unwrap()),
  affected_estimate: estimate(U.affected_estimate.unwrap()),
  owner_user_id: U.owner_user_id.unwrap(),
  detected_at: instantField(true),
  status: U.status.unwrap(),
  controller_notified_at: instantField(false),
  authority_notified_at: instantField(false),
});

export function BreachUpdateForm({
  breach: b,
  version,
  onCancel,
  onDone,
}: {
  breach: BreachDTO;
  version: EtagVersion;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.breaches');
  const tStatus = useTranslations('admin.privacy.breaches.statuses');
  const guard = useStepUpGuard();
  const form = useApiForm(updateSchema, {
    title: b.title,
    description: b.description,
    data_categories: joinTokens(b.data_categories),
    affected_estimate: b.affected_estimate === undefined ? '' : String(b.affected_estimate),
    owner_user_id: b.owner_user_id,
    detected_at: toZonedInput(b.detected_at, TZ),
    status: b.status,
    controller_notified_at: toZonedInput(b.controller_notified_at, TZ),
    authority_notified_at: toZonedInput(b.authority_notified_at, TZ),
  });
  return (
    <ApiForm
      id={`breach-update-${b.breach_id}`}
      form={form}
      labels={{
        title: t('titleField'),
        description: t('description'),
        data_categories: t('categories'),
        affected_estimate: t('affectedEstimate'),
        owner_user_id: t('owner'),
        detected_at: t('detectedAt'),
        status: t('status'),
        controller_notified_at: t('controllerNotifiedAt'),
        authority_notified_at: t('authorityNotifiedAt'),
      }}
      submit={(values) =>
        guard(async () => {
          const body = dirtyValues(values, form.formState.dirtyFields);
          return okData(
            await version.send((headers) => adminUpdateBreach(b.breach_id, body, { headers })),
          );
        })
      }
      onSuccess={onDone}
    >
      <TextField name="title" hint={t('noNamesHint')} autoComplete="off" required />
      <TextAreaField name="description" hint={t('noNamesHint')} rows={8} required />
      <TextField
        name="data_categories"
        hint={t('categoriesHint')}
        autoComplete="off"
        spellCheck={false}
      />
      <TextField name="affected_estimate" inputMode="numeric" hint={t('affectedEstimateHint')} />
      <TextField name="owner_user_id" hint={t('ownerHint')} autoComplete="off" spellCheck={false} />
      <TextField
        name="detected_at"
        type="datetime-local"
        hint={t('detectedAtEarlierHint')}
        required
      />
      <SelectField
        name="status"
        options={forwardBreachStatuses(b.status).map((value) => ({
          value,
          label: tStatus(value),
        }))}
        hint={t('statusHint')}
        required
      />
      <TextField name="controller_notified_at" type="datetime-local" hint={t('notifiedOnceHint')} />
      <TextField name="authority_notified_at" type="datetime-local" hint={t('notifiedOnceHint')} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

/** Kaydı kapat: kapanan ihlal kaydı bir daha değişmez (Go); açık onay kapısı + onay sorusu. */
export function BreachClose({
  breachId,
  version,
  onDone,
}: {
  breachId: string;
  version: EtagVersion;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.breaches.close');
  return (
    <SectionCard aria-labelledby={`breach-close-${breachId}`}>
      <h3 id={`breach-close-${breachId}`} className={cardSubheadingClassName}>
        {t('title')}
      </h3>
      <AcknowledgeGate warning={t('warning')} label={t('ack')}>
        <ActionButton
          appearance={{ variant: 'destructive' }}
          confirm={t('confirm')}
          run={async () =>
            okData(
              await version.send((headers) =>
                adminUpdateBreach(breachId, { status: 'closed' }, { headers }),
              ),
            )
          }
          onDone={onDone}
        >
          {t('submit')}
        </ActionButton>
      </AcknowledgeGate>
    </SectionCard>
  );
}
