'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  CipSecimi,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { noticeVariants } from '@/components/ui/notice';
import {
  addPipelineNote,
  updatePipelineItem,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { PipelineItemDTO, PipelineTimelineEntryDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import type { EtagVersion } from '@/lib/forms/use-etag';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

import type { Assignee } from '../assignees';
import {
  type ItemFields,
  itemFieldsOf,
  LOST_REASONS,
  NEXT_STEP_MAX,
  NOTE_KINDS,
  NOTE_MAX,
  patchBody,
  PIPELINE_STAGES,
  type PipelineStage,
  STAGE_TONE,
} from '../model';

/**
 * İzleme kaydının ortak form parçaları (WEB-187): aşama çipi, alan düzenleme formu (`updatePipelineItem`, `If-Match`
 * zorunlu; 412'de "kayıt sen bakarken değişti" bandı) ve not yazma (`addPipelineNote`, tür çipleri + KVKK uyarısı).
 * Hem kart ayrıntısında hem takvimin yan panelinde (`compact`) kullanılır. Yetki Go'da; burada yalnız gönderim.
 */
export function StageChip({ stage, className }: { stage: PipelineStage; className?: string }) {
  const t = useTranslations('company.pipeline.stages');
  return (
    <DurumCipi ton={STAGE_TONE[stage]} className={className}>
      {t(stage)}
    </DurumCipi>
  );
}

const STAGE_DOT: Record<PipelineStage, string> = {
  interested: 'bg-muted-foreground',
  contacted: 'bg-primary',
  negotiating: 'bg-warning-foreground',
  won: 'bg-success',
  lost: 'bg-destructive',
};

/** Aşama noktası (süs; aşamanın adı yanında ya da ekran okuyucu metninde yazar). */
export function StageDot({ stage, className }: { stage: PipelineStage; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('size-2.5 shrink-0 rounded-full', STAGE_DOT[stage], className)}
    />
  );
}

/**
 * 412 bandı: kayıt başkası tarafından değiştirildi. `onReload` güncel hâli okur (sayfada `router.refresh()`, panelde
 * kaydın yeniden okunması); yeni ETag gelince form güncel veriyle yeniden kurulur.
 */
export function StaleBand({ stale, onReload }: { stale: boolean; onReload: () => void }) {
  const t = useTranslations('company.pipeline.fields');
  if (!stale) return null;
  return (
    <div
      role="alert"
      className={noticeVariants({ variant: 'warning', className: 'flex flex-col gap-3' })}
    >
      <p className="m-0">{t('stale')}</p>
      <button
        type="button"
        onClick={onReload}
        className={buttonVariants({ variant: 'outline', size: 'sm', className: 'self-start' })}
      >
        {t('reload')}
      </button>
    </div>
  );
}

const fieldsSchema = z.object({
  stage: z.enum(PIPELINE_STAGES),
  lost_reason: z.union([z.literal(''), z.enum(LOST_REASONS)]),
  assignee_user_id: z.string(),
  next_step: z.string().trim().max(NEXT_STEP_MAX),
  next_step_on: z.union([z.literal(''), z.iso.date()]),
});

/**
 * Aşama, vazgeçme nedeni (yalnız Vazgeçildi), sorumlu, sonraki adım ve tarihi. Yalnız değişen alanlar gider (`""`
 * alanı boşaltır); değişiklik yoksa istek gitmez. Başarıda yeni kayıt `onSaved`'e, yeni ETag `send`'e.
 */
export function PipelineFieldsForm({
  id,
  orgId,
  item,
  send,
  assignees,
  compact = false,
  onSaved,
}: {
  id: string;
  orgId: string;
  item: PipelineItemDTO;
  send: EtagVersion['send'];
  assignees: readonly Assignee[];
  compact?: boolean;
  onSaved?: (item: PipelineItemDTO) => void;
}) {
  const t = useTranslations('company.pipeline');
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const before = useRef<ItemFields>(itemFieldsOf(item));
  const form = useApiForm(fieldsSchema, itemFieldsOf(item));
  const stage = useWatch({ control: form.control, name: 'stage' });
  // Üye listesinde olmayan (ayrılmış ya da okunamamış) sorumlu da seçili görünsün.
  const options = [...assignees];
  if (item.assignee && !options.some((a) => a.userId === item.assignee?.user_id)) {
    options.unshift({ userId: item.assignee.user_id, name: item.assignee.display_name });
  }
  const labels = {
    stage: t('fields.stage'),
    lost_reason: t('fields.lostReason'),
    assignee_user_id: t('fields.assignee'),
    next_step: t('fields.nextStep'),
    next_step_on: t('fields.nextStepOn'),
  };
  return (
    <ApiForm
      id={id}
      form={form}
      labels={labels}
      errorFocus="firstField"
      submit={(values) =>
        guard(async () => {
          setSaved(false);
          const body = patchBody(before.current, values as ItemFields);
          if (!body) return null;
          return okData(
            await send((headers) => updatePipelineItem(orgId, item.item_id, body, { headers })),
          );
        })
      }
      onSuccess={(result) => {
        setSaved(true);
        if (!result) return;
        before.current = itemFieldsOf(result);
        form.reset(itemFieldsOf(result));
        onSaved?.(result);
      }}
    >
      <div
        className={cn(
          'grid min-w-0 grid-cols-1 gap-x-4 [&>div]:mb-4',
          !compact && 'sm:grid-cols-2',
        )}
      >
        <SelectField
          name="stage"
          options={PIPELINE_STAGES.map((value) => ({ value, label: t(`stages.${value}`) }))}
        />
        {stage === 'lost' ? (
          <SelectField
            name="lost_reason"
            empty={t('fields.noReason')}
            options={LOST_REASONS.map((value) => ({ value, label: t(`lostReasons.${value}`) }))}
          />
        ) : null}
        <SelectField
          name="assignee_user_id"
          empty={t('fields.unassigned')}
          options={options.map((a) => ({
            value: a.userId,
            label: a.name || t('fields.formerMember'),
          }))}
        />
        <TextField name="next_step" autoComplete="off" />
        <TextField name="next_step_on" type="date" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton className={buttonVariants({ size: 'sm' })}>{t('fields.save')}</SubmitButton>
        <SavedStatus saved={saved} />
      </div>
    </ApiForm>
  );
}

const noteSchema = z.object({
  kind: z.enum(NOTE_KINDS),
  body: z.string().trim().min(1).max(NOTE_MAX),
  occurred_on: z.union([z.literal(''), z.iso.date()]),
});

/**
 * Not yazma: tür çipleri (Not, Telefon, E-posta, Toplantı), metin (1–2000) ve isteğe bağlı gün (`compact`'ta yok).
 * Metnin altında sabit KVKK uyarısı (tasarım §7-1). Gönderim `Idempotency-Key` taşır (aynı gövdeyle yeniden deneme
 * ikinci not açmaz). Not eklemek kaydın ETag'ini değiştirmez (BE-286).
 */
export function NoteComposer({
  id,
  orgId,
  itemId,
  compact = false,
  onAdded,
}: {
  id: string;
  orgId: string;
  itemId: string;
  compact?: boolean;
  onAdded?: (entry: PipelineTimelineEntryDTO) => void;
}) {
  const t = useTranslations('company.pipeline');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(noteSchema, { kind: 'note', body: '', occurred_on: '' });
  const labels = {
    kind: t('notes.kind'),
    body: t('notes.body'),
    occurred_on: t('notes.occurredOn'),
  };
  return (
    <ApiForm
      id={id}
      form={form}
      labels={labels}
      errorFocus="firstField"
      submit={(values) =>
        guard(async () => {
          setSaved(false);
          const body = {
            kind: values.kind,
            body: values.body,
            ...(values.occurred_on ? { occurred_on: values.occurred_on } : {}),
          };
          return okData(
            await addPipelineNote(orgId, itemId, body, { headers: idempotency.headers(body) }),
          );
        })
      }
      onSuccess={(entry) => {
        idempotency.reset();
        form.reset({ kind: form.getValues('kind'), body: '', occurred_on: '' });
        setSaved(true);
        onAdded?.(entry);
      }}
    >
      <div className="flex min-w-0 flex-col gap-4 [&>div]:mb-0">
        <CipSecimi
          name="kind"
          type="radio"
          options={NOTE_KINDS.map((value) => ({ value, label: t(`noteKinds.${value}`) }))}
        />
        <TextAreaField name="body" rows={compact ? 3 : 4} hint={t('notes.kvkk')} />
        {compact ? null : <TextField name="occurred_on" type="date" />}
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton className={buttonVariants({ size: 'sm', variant: 'secondary' })}>
            {t('notes.add')}
          </SubmitButton>
          <SavedStatus saved={saved} />
        </div>
      </div>
    </ApiForm>
  );
}
