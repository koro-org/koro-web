'use client';

import { ChevronDownIcon, MoveIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type DragEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NativeSelect } from '@/components/ui/native-select';
import { AnswerChip } from '@/features/club-inquiries/components/answer-chip';
import { Link } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { etagOf, ifMatchHeaders, isPreconditionFailed } from '@/lib/api/etag';
import {
  getPipelineItem,
  updatePipelineItem,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { PipelineItemDTO, PipelineStageCountsDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import {
  boardColumns,
  CLOSED_STAGES,
  hostLine,
  initials,
  isClosedStage,
  itemTitle,
  LOST_REASONS,
  type LostReason,
  moveCounts,
  PIPELINE_STAGES,
  PIPELINE_TIME_ZONE,
  type PipelineStage,
} from '../model';
import { StageDot } from './pipeline-forms';

/** Kayıt sen bakarken değişti (taşımadan önceki okuma başka bir sürüm gösterdi). */
class StaleCard extends Error {
  constructor(readonly current: PipelineItemDTO) {
    super('stale');
  }
}

type Move = { item: PipelineItemDTO; to: PipelineStage };

/**
 * İzlenenler panosu (WEB-187; tasarım §6.3): beş aşama sütunu, sütun başında Go'nun sayısı (`counts_by_stage`). Kartlar
 * sonraki adım tarihine, sonra son harekete göre sıralı; kapalı iki sütun (Anlaşıldı, Vazgeçildi) daraltılmış gelir
 * ve yalnız son 90 günde kapananları gösterir.
 *
 * Taşıma: her kartta klavye ve ekran okuyucuyla çalışan "Aşamayı değiştir" menüsü (asıl yol); geniş ekranda ek
 * olarak HTML5 sürükle-bırak (kütüphane yok, CSP uyumlu). Vazgeçildi'ye taşırken küçük pencere nedeni sorar (isteğe
 * bağlı). Taşıma önce kaydı ETag'iyle okur; kart ekrandaki sürümden farklıysa (başkası değiştirmiş) taşımaz, kartı
 * güncel hâliyle yeniler ve söyler; PATCH 412 de aynı yoldan. Başarıda kart yeni sütununa geçer, sayaçlar yerinde
 * güncellenir, odak kartın menü düğmesine döner ve sonuç canlı bölgede duyurulur.
 *
 * Dar ekranda (1280 px altı; beş sütun okunur genişlikte sığmaz) pano aşama düğmelerine döner: bir seferde tek sütun
 * (yatay kaydırma yok). Geniş ekranda açık sütunlar eşit, daraltılmış sütun onların 0,8'i genişliktedir: kapalı sütunlar
 * açılınca beşi de kaydırmadan sığar (WEB-201; 1280 px'te kartın içi ~145 px).
 */
export function PipelineBoard({
  orgId,
  items: initialItems,
  counts: initialCounts,
  today,
}: {
  orgId: string;
  items: readonly PipelineItemDTO[];
  counts?: PipelineStageCountsDTO;
  today: string;
}) {
  const t = useTranslations('company.pipeline');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const [state, setState] = useState({
    source: initialItems,
    items: [...initialItems],
    counts: initialCounts,
  });
  let current = state;
  if (state.source !== initialItems) {
    current = { source: initialItems, items: [...initialItems], counts: initialCounts };
    setState(current);
  }
  const [selected, setSelected] = useState<PipelineStage>('interested');
  const [expanded, setExpanded] = useState<Partial<Record<PipelineStage, boolean>>>({});
  const [announcement, setAnnouncement] = useState('');
  const [problem, setProblem] = useState<string>();
  const [lostMove, setLostMove] = useState<PipelineItemDTO>();
  const [dragOver, setDragOver] = useState<PipelineStage>();
  const columns = boardColumns(current.items, today);

  // Odak dönüşü (taşıma, hata, pencere kapanışı): kartın menü düğmesi. Taşınan kart başka sütunda yeniden kurulur;
  // odak ancak React yeni düğmeyi yerleştirdikten (commit) ve kapanan menünün odak tuzağı söküldükten sonra
  // verilebilir. Bu yüzden hedef bekletilir: her commit'ten sonra (`useEffect`) ve menünün kapanış odağında
  // (`onCloseAutoFocus`, Radix'in eski düğmeye dönüşü yerine) denenir; odak gerçekten oturunca bırakılır.
  const pendingFocus = useRef<string | undefined>(undefined);
  const [, setFocusRequest] = useState(0);
  const tryFocus = () => {
    const id = pendingFocus.current;
    if (!id) return false;
    const target = document.querySelector<HTMLElement>(`[data-stage-trigger="${id}"]`);
    if (!target) return false;
    target.focus();
    if (document.activeElement !== target) return false;
    pendingFocus.current = undefined;
    return true;
  };
  useEffect(() => {
    tryFocus();
  });
  const focusCard = (itemId: string) => {
    pendingFocus.current = itemId;
    setFocusRequest((n) => n + 1);
  };
  const onMenuCloseFocus = (event: Event) => {
    if (!pendingFocus.current) return;
    event.preventDefault();
    tryFocus();
  };

  const replace = (next: PipelineItemDTO, counts = current.counts) =>
    setState((s) => ({
      ...s,
      items: s.items.map((i) => (i.item_id === next.item_id ? next : i)),
      counts,
    }));

  const move = async ({ item, to }: Move, lostReason?: LostReason) => {
    if (item.stage === to) return;
    setProblem(undefined);
    setAnnouncement('');
    const result = await action.run(async () => {
      try {
        const read = await getPipelineItem(orgId, item.item_id, NO_STORE);
        const latest = okData(read);
        if (latest.updated_at !== item.updated_at) throw new StaleCard(latest);
        const body = {
          stage: to,
          ...(to === 'lost' && lostReason ? { lost_reason: lostReason } : {}),
        };
        return okData(
          await updatePipelineItem(orgId, item.item_id, body, {
            headers: ifMatchHeaders(etagOf(read)),
          }),
        );
      } catch (error) {
        if (error instanceof StaleCard) return error;
        if (isPreconditionFailed(error)) {
          return new StaleCard(okData(await getPipelineItem(orgId, item.item_id, NO_STORE)));
        }
        throw error;
      }
    });
    if (!result.ok) {
      focusCard(item.item_id);
      return;
    }
    const value = result.value;
    if (value instanceof StaleCard) {
      replace(value.current, moveCounts(current.counts, item.stage, value.current.stage));
      setProblem(t('board.stale', { title: itemTitle(item) }));
      focusCard(item.item_id);
      return;
    }
    replace(value, moveCounts(current.counts, item.stage, value.stage));
    if (isClosedStage(value.stage)) setExpanded((e) => ({ ...e, [value.stage]: true }));
    setSelected(value.stage);
    setAnnouncement(
      t('board.moved', { title: itemTitle(value), stage: t(`stages.${value.stage}`) }),
    );
    focusCard(value.item_id);
  };

  const request = (item: PipelineItemDTO, to: PipelineStage) => {
    if (to === item.stage) return;
    if (to === 'lost') setLostMove(item);
    else void move({ item, to });
  };

  const onDrop = (event: DragEvent<HTMLElement>, to: PipelineStage) => {
    event.preventDefault();
    setDragOver(undefined);
    const id = event.dataTransfer.getData('text/plain');
    const item = current.items.find((i) => i.item_id === id);
    if (item) request(item, to);
  };

  const count = (stage: PipelineStage) => current.counts?.[stage] ?? columns[stage].length;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {problem || action.errorKey ? (
        <p role="alert" className="m-0 font-medium text-destructive">
          {problem ?? (action.errorKey ? tk(action.errorKey) : null)}
        </p>
      ) : null}
      <div
        role="group"
        aria-label={t('board.stageSwitch')}
        className="flex flex-wrap gap-2 xl:hidden"
      >
        {PIPELINE_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            aria-pressed={selected === stage}
            onClick={() => {
              setSelected(stage);
              if (isClosedStage(stage)) setExpanded((e) => ({ ...e, [stage]: true }));
            }}
            className={buttonVariants({
              variant: selected === stage ? 'default' : 'secondary',
              size: 'sm',
            })}
          >
            {t(`stages.${stage}`)}
            <span className="tabular-nums">{count(stage)}</span>
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-start xl:gap-3">
        {PIPELINE_STAGES.map((stage) => {
          const closed = (CLOSED_STAGES as readonly string[]).includes(stage);
          return (
            <BoardColumn
              key={stage}
              stage={stage}
              count={count(stage)}
              items={columns[stage]}
              closed={closed}
              expanded={!closed || Boolean(expanded[stage])}
              onToggle={() => setExpanded((e) => ({ ...e, [stage]: !e[stage] }))}
              selected={selected === stage}
              dragOver={dragOver === stage}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                if (dragOver !== stage) setDragOver(stage);
              }}
              onDragLeave={() => setDragOver((d) => (d === stage ? undefined : d))}
              onDrop={(event) => onDrop(event, stage)}
            >
              {columns[stage].map((item) => (
                <BoardCard
                  key={item.item_id}
                  orgId={orgId}
                  item={item}
                  busy={action.pending}
                  onMove={(to) => {
                    // Taşıma süresince Radix kapanışta eski düğmeye dönmesin: hedef baştan bekletilir.
                    pendingFocus.current = item.item_id;
                    request(item, to);
                  }}
                  onMenuCloseFocus={onMenuCloseFocus}
                />
              ))}
            </BoardColumn>
          );
        })}
      </div>
      <LostReasonDialog
        item={lostMove}
        onCancel={() => {
          const id = lostMove?.item_id;
          setLostMove(undefined);
          if (id) focusCard(id);
        }}
        onConfirm={(reason) => {
          const item = lostMove;
          setLostMove(undefined);
          if (item) void move({ item, to: 'lost' }, reason);
        }}
      />
    </div>
  );
}

function BoardColumn({
  stage,
  count,
  items,
  closed,
  expanded,
  onToggle,
  selected,
  dragOver,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: {
  stage: PipelineStage;
  count: number;
  items: readonly PipelineItemDTO[];
  closed: boolean;
  expanded: boolean;
  onToggle: () => void;
  selected: boolean;
  dragOver: boolean;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  children: ReactNode;
}) {
  const t = useTranslations('company.pipeline');
  const headingId = useId();
  const listId = useId();
  return (
    <section
      aria-labelledby={headingId}
      data-stage={stage}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'min-w-0 flex-col gap-3 rounded-2xl bg-muted/60 p-3 ring-1 ring-transparent ring-inset xl:p-2',
        selected ? 'flex' : 'hidden xl:flex',
        expanded ? 'xl:flex-1' : 'xl:flex-[0.8]',
        dragOver && 'ring-primary',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2
          id={headingId}
          className="m-0 flex min-h-8 items-center gap-2 text-[15px] leading-[22px] font-bold whitespace-nowrap"
        >
          <StageDot stage={stage} />
          {t(`stages.${stage}`)}
          <span className="font-semibold text-muted-foreground tabular-nums">
            <span className="sr-only">: </span>
            {t('board.count', { count })}
          </span>
        </h2>
        {closed ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={onToggle}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              '-mx-2 px-2 panel:px-2',
            )}
          >
            {expanded ? t('board.collapse') : t('board.expand')}
            <ChevronDownIcon aria-hidden="true" className={cn(expanded && 'rotate-180')} />
          </button>
        ) : null}
      </div>
      {closed ? <p className={ikincilClassName}>{t('board.closedWindow')}</p> : null}
      <div id={listId} hidden={!expanded} className="min-w-0">
        {items.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">{children}</ul>
        ) : (
          <p className={cn(ikincilClassName, 'px-1 py-2')}>{t('board.emptyColumn')}</p>
        )}
      </div>
    </section>
  );
}

/**
 * Pano kartı. Dar kartta (panonun sütunları, telefon) üst satır takvim yaprağı ve sorumlu, altında kartın bütün
 * genişliğinde ad ve kulüp; 28rem'den geniş kartta (tablet ve dar dizüstünün tek sütunu) ad ve kulüp yaprağın yanında.
 * Ad kelime ortasından bölünmez: yalnız kartın genişliğine tek başına sığmayan kelime kırılır (WEB-201).
 */
function BoardCard({
  orgId,
  item,
  busy,
  onMove,
  onMenuCloseFocus,
}: {
  orgId: string;
  item: PipelineItemDTO;
  busy: boolean;
  onMove: (to: PipelineStage) => void;
  /** Menü kapanınca odak: bekleyen hedef varsa Radix'in eski düğmeye dönüşü yerine o. */
  onMenuCloseFocus: (event: Event) => void;
}) {
  const t = useTranslations('company.pipeline');
  const format = useFormatter();
  const title = itemTitle(item);
  const starts = item.event?.starts_at;
  const paths = orgPanelPaths('company', orgId);
  const nextOn = item.next_step_on
    ? format.dateTime(new Date(`${item.next_step_on}T12:00:00Z`), {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })
    : undefined;
  const assignee = item.assignee?.display_name;
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', item.item_id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      className="@container/kart relative flex min-w-0 flex-col gap-2 rounded-xl bg-card p-3 ring-1 ring-border ring-inset has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring hover:ring-input"
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 @md/kart:grid-cols-[auto_minmax(0,1fr)_auto]">
        {starts ? <TakvimYapragi date={starts} timeZone={PIPELINE_TIME_ZONE} size="sm" /> : null}
        <div
          className={cn(
            'col-span-2 row-start-2 flex min-w-0 flex-col gap-0.5 @md/kart:row-start-1',
            starts && '@md/kart:col-span-1 @md/kart:col-start-2',
          )}
        >
          <h3 className="m-0 text-[15px] leading-[22px] font-semibold">
            <Link
              href={paths.company.pipelineItem(item.item_id)}
              className="text-foreground no-underline outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] hover:text-primary"
            >
              {title}
            </Link>
          </h3>
          <p className={ikincilClassName}>{hostLine(item)}</p>
        </div>
        <span
          className={cn(
            'col-start-2 row-start-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold @md/kart:col-start-3',
            assignee ? 'bg-secondary text-secondary-foreground' : 'bg-muted text-muted-foreground',
          )}
          title={assignee ? t('board.assignee', { name: assignee }) : t('board.unassigned')}
        >
          <span aria-hidden="true">{assignee ? initials(assignee) : '–'}</span>
          <span className="sr-only">
            {assignee ? t('board.assignee', { name: assignee }) : t('board.unassigned')}
          </span>
        </span>
      </div>
      {item.next_step || nextOn ? (
        <p
          className={cn(
            'm-0 rounded-lg px-2 py-1 panel-govde-kucuk',
            item.overdue ? 'bg-warning text-warning-foreground' : 'bg-muted text-foreground',
          )}
        >
          {t('board.nextStep', { step: item.next_step ?? '—' })}
          {nextOn ? ` · ${nextOn}` : null}
          {item.overdue ? <span className="font-semibold">{` · ${t('overdue')}`}</span> : null}
        </p>
      ) : null}
      {item.event?.deleted || item.event?.status === 'cancelled' ? (
        <p className="m-0">
          <span className="inline-flex min-h-6 items-center rounded-full px-2.5 text-xs font-semibold text-destructive ring-1 ring-destructive ring-inset">
            {item.event.deleted ? t('eventDeleted') : t('eventCancelled')}
          </span>
        </p>
      ) : null}
      <AnswerChip inquiry={item.inquiry} />
      <div className="relative z-10 flex justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-stage-trigger={item.item_id}
              aria-label={t('board.moveLabel', { title })}
              aria-disabled={busy || undefined}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                '-mx-2 max-w-none px-2 panel:px-2',
              )}
            >
              <MoveIcon aria-hidden="true" />
              {t('board.move')}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onCloseAutoFocus={onMenuCloseFocus}>
            <DropdownMenuLabel>{t('board.moveTo')}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={item.stage}
              onValueChange={(value) => {
                if (!busy) onMove(value as PipelineStage);
              }}
            >
              {PIPELINE_STAGES.map((stage) => (
                <DropdownMenuRadioItem key={stage} value={stage}>
                  {t(`stages.${stage}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

/** Vazgeçildi'ye taşırken neden (isteğe bağlı): "Neden belirtme" varsayılan. */
function LostReasonDialog({
  item,
  onCancel,
  onConfirm,
}: {
  item: PipelineItemDTO | undefined;
  onCancel: () => void;
  onConfirm: (reason: LostReason | undefined) => void;
}) {
  const t = useTranslations('company.pipeline');
  const [reason, setReason] = useState('');
  const selectId = useId();
  return (
    <Dialog
      open={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) {
          setReason('');
          onCancel();
        }
      }}
    >
      <DialogContent data-density="panel" onCloseAutoFocus={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="panel-baslik-2">{t('lostDialog.title')}</DialogTitle>
          <DialogDescription className="panel-govde">
            {item ? t('lostDialog.body', { title: itemTitle(item) }) : null}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={selectId} className="text-sm leading-5 font-semibold">
            {t('fields.lostReason')}
          </label>
          <NativeSelect id={selectId} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">{t('fields.noReason')}</option>
            {LOST_REASONS.map((value) => (
              <option key={value} value={value}>
                {t(`lostReasons.${value}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <DialogFooter>
          <button
            type="button"
            onClick={() => {
              setReason('');
              onCancel();
            }}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('lostDialog.cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              const value = LOST_REASONS.find((r) => r === reason);
              setReason('');
              onConfirm(value);
            }}
            className={buttonVariants({ size: 'sm' })}
          >
            {t('lostDialog.confirm')}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
