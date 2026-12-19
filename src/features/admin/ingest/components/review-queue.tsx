'use client';

import { ArrowLeftIcon, ChevronDownIcon, EllipsisIcon, KeyboardIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { useMfaStepUp } from '@/components/forms/step-up';
import { useTermsGate } from '@/components/forms/terms-retry';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { Link } from '@/i18n/navigation';
import {
  adminApproveImportedEvent,
  adminDeleteImportedEvent,
  adminListImportedEvents,
  adminRejectImportedEvent,
  adminSetImportedEventStatus,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminImportedEventDTO,
  AdminImportedEventList,
  AdminRejectInputBodyReason,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ApiError, okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { IDEMPOTENCY_HEADER, newIdempotencyKey } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { ADMIN_PAGE_SIZE } from '../../list';
import {
  type Decision,
  decisionsFor,
  nextAfter,
  type QueueStatus,
  REJECT_REASONS,
  SELECTED_PARAM,
  SOURCE_PARAM,
  step,
} from '../list';
import { ReviewPanel } from './review-panel';
import { ReviewRow } from './review-row';

/** Geri al süresi (07 §4.6): karar bu süre sonunda gönderilir; sekme kapanırsa kayıt kuyrukta kalır (güvenli). */
export const UNDO_MS = 5000;

type Pending = { timer: ReturnType<typeof setTimeout>; fire: () => void };

/** Kısayolun yazı alanında ya da açık katmanda çalışmaması için (07 §4.6: girdi odaktayken kapalı). */
function ignoresShortcut(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"], [role="menu"]',
    ),
  );
}

/**
 * Onay kuyruğu (07 §4.6 KU; Q-82, BE-233): solda kayıtlar (bekleyende en eski önce), sağda seçili kaydın paneli.
 * Seçim adreste `?secili=<uuid>` (sunucu ilk çizimde paneli açar; sonraki seçimler gezinmesiz `replaceState`).
 *
 * Kararlar (onayla, reddet, gizle, geri aç) hemen listeden düşer, sıradaki kayıt açılır ve 5 sn "Geri al" toast'ı
 * görünür; istek bu süre sonunda gider (Go'da "kuyruğa geri koy" ucu yok, BE-233 notu). Bileşen sökülürse bekleyen
 * kararlar hemen gönderilir; gönderim başarısızsa kayıt listeye döner ve hata toast'ı kalır. Sil geri alınamaz:
 * onay penceresi, hemen gönderim. Klavye: `J`/`K`, `A`, `R`, `H`, `S`, `Esc`, `?`.
 */
export function ReviewQueue({
  status,
  sourceId,
  sourceCount,
  first,
  selectedId,
}: {
  status: QueueStatus;
  sourceId?: string;
  sourceCount?: number;
  first: AdminImportedEventList;
  selectedId?: string;
}) {
  const t = useTranslations('admin.ingest.queue');
  const { tk, has, audience } = useKeyTranslator();
  const stepUp = useMfaStepUp();
  const termsGate = useTermsGate();
  const pages = useCursorPages<AdminImportedEventDTO>(first, (cursor) =>
    adminListImportedEvents({
      status,
      ...(sourceId ? { source_id: sourceId } : {}),
      limit: ADMIN_PAGE_SIZE,
      cursor,
    }),
  );
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | undefined>(selectedId);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [deleting, setDeleting] = useState<AdminImportedEventDTO>();
  const pending = useRef(new Map<string, Pending>());

  const visible = pages.items.filter((e) => !gone.has(e.id));
  const ids = visible.map((e) => e.id);
  const current = visible.find((e) => e.id === selected);
  const baseQuery = sourceId ? { [SOURCE_PARAM]: sourceId } : {};
  const statusQuery = status === 'pending_review' ? {} : { durum: status };

  // Sökülünce bekleyen kararlar gönderilir (yalnız sekme kapanırsa gitmez; kayıt kuyrukta kalır).
  useEffect(() => {
    const map = pending.current;
    return () => {
      for (const item of map.values()) {
        clearTimeout(item.timer);
        item.fire();
      }
      map.clear();
    };
  }, []);

  const select = (id: string | undefined) => {
    setSelected(id);
    setRejectOpen(false);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(SELECTED_PARAM, id);
    else url.searchParams.delete(SELECTED_PARAM);
    window.history.replaceState(null, '', url);
    if (id) document.getElementById(`review-row-${id}`)?.scrollIntoView?.({ block: 'nearest' });
  };

  const toggleGone = (id: string, on: boolean) =>
    setGone((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // Hesabı çıkmış kaynağın kaydı yayına alınamaz (BE-253): kaynağın değil, kaydın dilinde söylenir.
  const errorText = (error: unknown) =>
    error instanceof ApiError && error.code === 'ingest.account_opted_out'
      ? t('optedOut')
      : tk(problemMessageKey(error, has, audience));

  const send = (
    event: AdminImportedEventDTO,
    decision: Decision,
    reason?: AdminRejectInputBodyReason,
  ) => {
    const headers = { [IDEMPOTENCY_HEADER]: newIdempotencyKey() };
    const call = async () => {
      switch (decision) {
        case 'approve':
          return okData(await adminApproveImportedEvent(event.id, { headers }));
        case 'reject':
          return okData(await adminRejectImportedEvent(event.id, { reason: reason! }, { headers }));
        case 'hide':
          return okData(
            await adminSetImportedEventStatus(event.id, { status: 'hidden' }, { headers }),
          );
        case 'restore':
          return okData(
            await adminSetImportedEventStatus(event.id, { status: 'imported' }, { headers }),
          );
      }
    };
    return termsGate(() => stepUp(call));
  };

  const undo = (id: string) => {
    const item = pending.current.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.current.delete(id);
    toast.dismiss(`ingest-${id}`);
    toggleGone(id, false);
    select(id);
  };

  const decide = (
    event: AdminImportedEventDTO,
    decision: Decision,
    reason?: AdminRejectInputBodyReason,
  ) => {
    if (pending.current.has(event.id)) return;
    const next = nextAfter(ids, event.id);
    toggleGone(event.id, true);
    select(next);
    const fire = () => {
      pending.current.delete(event.id);
      send(event, decision, reason).catch((error: unknown) => {
        toggleGone(event.id, false);
        toast.error(t('failed', { title: event.title }), { description: errorText(error) });
      });
    };
    pending.current.set(event.id, { timer: setTimeout(fire, UNDO_MS), fire });
    toast.success(t(`done.${decision}`, { title: event.title }), {
      id: `ingest-${event.id}`,
      duration: UNDO_MS,
      action: { label: t('done.undo'), onClick: () => undo(event.id) },
    });
  };

  const remove = async (event: AdminImportedEventDTO) => {
    try {
      await termsGate(() => stepUp(async () => okData(await adminDeleteImportedEvent(event.id))));
      const next = nextAfter(ids, event.id);
      toggleGone(event.id, true);
      select(next);
      toast.success(t('done.delete', { title: event.title }));
    } catch (error) {
      toast.error(t('failed', { title: event.title }), { description: errorText(error) });
    }
  };

  // Klavye (07 §4.6): her çizimde güncel durumla yeniden bağlanır.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (ignoresShortcut(e.target) || helpOpen || deleting) return;
      const key = e.key === '?' ? '?' : e.key.toLowerCase();
      const allowed = current ? decisionsFor(current) : null;
      const run = (fn: () => void) => {
        e.preventDefault();
        fn();
      };
      switch (key) {
        case 'j':
          return run(() => select(step(ids, selected, 1)));
        case 'k':
          return run(() => select(step(ids, selected, -1)));
        case 'escape':
          return current ? run(() => select(undefined)) : undefined;
        case '?':
          return run(() => setHelpOpen(true));
        case 'a':
          return current && allowed?.positive
            ? run(() => decide(current, allowed.positive!))
            : undefined;
        case 'r':
          return current && allowed?.negative === 'reject'
            ? run(() => setRejectOpen(true))
            : undefined;
        case 'h':
          return current && allowed?.negative === 'hide'
            ? run(() => decide(current, 'hide'))
            : undefined;
        case 's':
          return current && allowed?.skip
            ? run(() => select(nextAfter(ids, current.id)))
            : undefined;
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const empty = visible.length === 0 && !pages.hasMore;
  const needsSource = status === 'pending_review' && !sourceId && sourceCount === 0;
  return (
    <>
      <div
        className={cn('grid min-w-0 gap-4', !empty && 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]')}
      >
        <section aria-label={t('list')} className={cn('min-w-0', current && 'hidden lg:block')}>
          <div className="mb-2 flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setHelpOpen(true)}
              aria-keyshortcuts="?"
            >
              <KeyboardIcon aria-hidden="true" />
              {t('shortcuts.open')}
            </Button>
          </div>
          {empty ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border bg-card px-4 py-6 text-center">
              {needsSource ? (
                <>
                  <p>{t('noSources')}</p>
                  <Link className={baglantiClassName} href={ADMIN_PATHS.ingestSources}>
                    {t('seeSources')}
                  </Link>
                </>
              ) : (
                <p>
                  {sourceId
                    ? t('emptySource')
                    : status === 'pending_review'
                      ? t('empty')
                      : t('emptyTab')}
                </p>
              )}
            </div>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-1 p-0">
              {visible.map((event) => (
                <li key={event.id}>
                  <ReviewRow
                    event={event}
                    selected={event.id === selected}
                    href={{
                      pathname: ADMIN_PATHS.importedEvents,
                      query: { ...statusQuery, ...baseQuery, [SELECTED_PARAM]: event.id },
                    }}
                    onSelect={() => select(event.id)}
                  />
                </li>
              ))}
            </ol>
          )}
          <LoadMore pages={pages} />
        </section>
        {current ? (
          <section
            aria-labelledby={`review-title-${current.id}`}
            className="min-w-0 rounded-xl border bg-card p-4 sm:p-5"
          >
            <Button
              variant="ghost"
              size="sm"
              className="mb-2 lg:hidden"
              onClick={() => select(undefined)}
            >
              <ArrowLeftIcon aria-hidden="true" />
              {t('back')}
            </Button>
            <ReviewPanel event={current} />
            <DecisionBar
              event={current}
              rejectOpen={rejectOpen}
              onRejectOpenChange={setRejectOpen}
              onDecide={(decision, reason) => decide(current, decision, reason)}
              onSkip={() => select(nextAfter(ids, current.id))}
              onDelete={() => setDeleting(current)}
            />
          </section>
        ) : null}
      </div>
      <ShortcutHelp open={helpOpen} onOpenChange={setHelpOpen} />
      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteDialog.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('deleteDialog.description', { title: deleting?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('deleteDialog.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) void remove(deleting);
                setDeleting(undefined);
              }}
            >
              {t('deleteDialog.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Kısayol ipucu (görsel; düğmenin adı eylemin adıdır, kısayol `aria-keyshortcuts`). */
function Kbd({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden="true"
      className="rounded border border-current/30 px-1 font-sans text-xs leading-4 opacity-70"
    >
      {children}
    </kbd>
  );
}

/**
 * Karar satırı (07 §4.6): olumlu solda, olumsuz sağda, Atla en sağda; Sil `⋯` içinde ve onaylı. Reddet hazır gerekçe
 * menüsünü açar (`R` de açar; ilk gerekçe odakta, Enter seçer).
 */
function DecisionBar({
  event,
  rejectOpen,
  onRejectOpenChange,
  onDecide,
  onSkip,
  onDelete,
}: {
  event: AdminImportedEventDTO;
  rejectOpen: boolean;
  onRejectOpenChange: (open: boolean) => void;
  onDecide: (decision: Decision, reason?: AdminRejectInputBodyReason) => void;
  onSkip: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations('admin.ingest.queue');
  const firstReason = useRef<HTMLDivElement>(null);
  const allowed = decisionsFor(event);
  // `R` ile açılınca ilk gerekçe odakta: Enter seçer, oklar gezer (Radix menü odağı içeriğe verdikten sonra).
  useEffect(() => {
    if (!rejectOpen) return;
    const frame = requestAnimationFrame(() => firstReason.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [rejectOpen]);
  return (
    <div
      role="group"
      aria-label={t('actions.label')}
      className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4"
    >
      {allowed.positive ? (
        <Button onClick={() => onDecide(allowed.positive!)} aria-keyshortcuts="a">
          {t(`actions.${allowed.positive}`)}
          <Kbd>A</Kbd>
        </Button>
      ) : null}
      {allowed.negative === 'reject' ? (
        <DropdownMenu open={rejectOpen} onOpenChange={onRejectOpenChange}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" aria-keyshortcuts="r">
              {t('actions.reject')}
              <Kbd>R</Kbd>
              <ChevronDownIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{t('actions.rejectMenu')}</DropdownMenuLabel>
            {REJECT_REASONS.map((reason, index) => (
              <DropdownMenuItem
                key={reason}
                ref={index === 0 ? firstReason : undefined}
                onSelect={() => onDecide('reject', reason)}
              >
                {t(`rejectReasons.${reason}`)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {allowed.negative === 'hide' ? (
        <Button variant="outline" onClick={() => onDecide('hide')} aria-keyshortcuts="h">
          {t('actions.hide')}
          <Kbd>H</Kbd>
        </Button>
      ) : null}
      <div className="ms-auto flex items-center gap-2">
        {allowed.skip ? (
          <Button variant="ghost" onClick={onSkip} aria-keyshortcuts="s">
            {t('actions.skip')}
            <Kbd>S</Kbd>
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label={t('actions.more')}>
              <EllipsisIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              {t('actions.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

/** `?` kısayol listesi. */
function ShortcutHelp({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('admin.ingest.queue.shortcuts');
  const rows = [
    ['J', t('next')],
    ['K', t('prev')],
    ['A', t('positive')],
    ['R', t('reject')],
    ['H', t('hide')],
    ['S', t('skip')],
    ['Esc', t('close')],
    ['?', t('help')],
  ] as const;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
        </DialogHeader>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.map(([key, label]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="rounded border px-1.5 font-sans">{key}</kbd>
              </dt>
              <dd className="m-0">{label}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
