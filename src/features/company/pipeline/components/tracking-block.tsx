'use client';

import { useTranslations } from 'next-intl';

import {
  BolumBasligi,
  baglantiClassName,
  HataKutusu,
  ikincilClassName,
} from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FieldError } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { etagOf } from '@/lib/api/etag';
import { listOrgMembers } from '@/lib/api/generated/endpoints/orgs/orgs';
import {
  createPipelineItem,
  getPipelineItem,
  listPipelineItems,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { PipelineItemDTO } from '@/lib/api/generated/model';
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { useEtagVersion } from '@/lib/forms/use-etag';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

import { type Assignee, toAssignees } from '../assignees';
import type { TrackingSummary } from '../tracking';
import { NoteComposer, PipelineFieldsForm, StageChip, StaleBand } from './pipeline-forms';

const ITEM_EXISTS = 'pipeline.item_exists';

/**
 * Takvim yan panelinin Takip bloğu (WEB-187; tasarım §6.2-2, WEB-186'nın `tracking` yuvası). Kayıt yoksa "Takibe al"
 * (tek tık; aşama İlgileniliyor, sorumlu çağıran). 409 `pipeline.item_exists` (başkası az önce aldı) → kayıt
 * `?event_id=` ile bulunur ve açılır. Kayıt varsa aşama, sorumlu, sonraki adım + tarih (`If-Match`), hızlı not ve
 * "Takip kartını aç". Değişen aşama `onChange` ile takvime bildirilir (çipteki işaret). Toast yok: blok yerinde değişir.
 */
export function TrackingBlock({
  orgId,
  eventId,
  summary,
  onChange,
}: {
  orgId: string;
  eventId: string;
  summary: TrackingSummary | undefined;
  onChange: (summary: TrackingSummary) => void;
}) {
  const t = useTranslations('company.pipeline.tracking');
  return (
    <section aria-labelledby="takvim-panel-takip" className="flex flex-col gap-3 border-t pt-4">
      <BolumBasligi id="takvim-panel-takip">{t('title')}</BolumBasligi>
      {summary ? (
        <TrackedEditor
          key={summary.itemId}
          orgId={orgId}
          itemId={summary.itemId}
          onChange={onChange}
        />
      ) : (
        <StartTracking orgId={orgId} eventId={eventId} onChange={onChange} />
      )}
    </section>
  );
}

function StartTracking({
  orgId,
  eventId,
  onChange,
}: {
  orgId: string;
  eventId: string;
  onChange: (summary: TrackingSummary) => void;
}) {
  const t = useTranslations('company.pipeline.tracking');
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const idempotency = useIdempotencyKeeper();
  const start = async () => {
    const result = await action.run(async (): Promise<PipelineItemDTO> => {
      const body = { event_id: eventId };
      try {
        return okData(
          await createPipelineItem(orgId, body, { headers: idempotency.headers(body) }),
        );
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 409 || error.code !== ITEM_EXISTS) {
          throw error;
        }
        const existing = okData(
          await listPipelineItems(orgId, { event_id: eventId, limit: 1 }, NO_STORE),
        ).items[0];
        if (!existing) throw error;
        return existing;
      }
    });
    if (result.ok) {
      idempotency.reset();
      onChange({ itemId: result.value.item_id, stage: result.value.stage });
    }
  };
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => void start()}
        aria-disabled={action.blocked || undefined}
        className={buttonVariants({ size: 'sm' })}
      >
        {action.pending ? t('starting') : t('start')}
      </button>
      <p className={ikincilClassName}>{t('startHint')}</p>
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
    </div>
  );
}

type Tracked = { item: PipelineItemDTO; etag?: string; assignees: Assignee[] };

function TrackedEditor({
  orgId,
  itemId,
  onChange,
}: {
  orgId: string;
  itemId: string;
  onChange: (summary: TrackingSummary) => void;
}) {
  const t = useTranslations('company.pipeline.tracking');
  const tPanel = useTranslations('company.calendar.panel');
  const paths = orgPanelPaths('company', orgId);
  const read = useEphemeralRead<Tracked>(`pipeline:${itemId}`, async (signal) => {
    const [response, members] = await Promise.all([
      getPipelineItem(orgId, itemId, { signal, ...NO_STORE }),
      listOrgMembers(orgId, { status: 'active', limit: 100 }, { signal, ...NO_STORE })
        .then((r) => toAssignees(okData(r).items))
        .catch(() => [] as Assignee[]),
    ]);
    const etag = etagOf(response);
    return { item: okData(response), ...(etag ? { etag } : {}), assignees: members };
  });
  const version = useEtagVersion(read.data?.etag);
  if (read.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-2">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-4 w-2/5" />
      </div>
    );
  }
  if (read.isError || !read.data) {
    return (
      <HataKutusu
        small
        title={tPanel('loadError')}
        action={
          <button
            type="button"
            onClick={read.refetch}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {tPanel('retry')}
          </button>
        }
      />
    );
  }
  const data = read.data;
  const { item, assignees } = data;
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 flex flex-wrap items-center gap-2">
        <StageChip stage={item.stage} />
        <span className={ikincilClassName}>
          {item.assignee ? t('assignee', { name: item.assignee.display_name }) : t('unassigned')}
        </span>
      </p>
      <StaleBand stale={version.stale} onReload={read.refetch} />
      <PipelineFieldsForm
        key={version.generation}
        id="takvim-takip-alanlar"
        orgId={orgId}
        item={item}
        send={version.send}
        assignees={assignees}
        compact
        onSaved={(next) => {
          // Yalnız kayıt yenilenir; ETag okumadaki kalır (yenisi `send`'de): sürüm durumu sıfırlanmaz.
          read.replace({ ...data, item: next });
          onChange({ itemId: next.item_id, stage: next.stage });
        }}
      />
      <div className="flex flex-col gap-2 border-t pt-4">
        <h3 className="m-0 text-[15px] leading-[22px] font-bold">{t('quickNote')}</h3>
        <NoteComposer id="takvim-takip-not" orgId={orgId} itemId={item.item_id} compact />
      </div>
      <p className="m-0">
        <Link href={paths.company.pipelineItem(item.item_id)} className={baglantiClassName}>
          {t('openCard')}
        </Link>
      </p>
    </div>
  );
}
