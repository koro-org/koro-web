'use client';

import { ExternalLinkIcon } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';

import { DurumCipi, PanelBant } from '@/components/koro/panel/panel-p2';
import { OnayPenceresi } from '@/components/koro/panel/onay';
import {
  BolumBasligi,
  baglantiClassName,
  ikincilClassName,
  panelKartClassName,
  TanimListesi,
} from '@/components/koro/panel/sayfa';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { LoadMore } from '@/components/load-more';
import { EVENT_CATEGORIES } from '@/features/events/filters';
import { SELECTED_PARAM } from '@/features/company/calendar/model';
import { eventPath, orgPath } from '@/features/public/paths';
import { Link, useRouter } from '@/i18n/navigation';
import {
  deletePipelineItem,
  deletePipelineNote,
  listPipelineItemTimeline,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { PipelineItemDTO, PipelineTimelineEntryDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { useEtagVersion } from '@/lib/forms/use-etag';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import type { Assignee } from '../assignees';
import { activityKey, isNoteKind, isStage, PIPELINE_TIME_ZONE } from '../model';
import { NoteComposer, PipelineFieldsForm, StaleBand } from './pipeline-forms';

/** Zaman çizelgesi sayfa boyu. */
export const TIMELINE_PAGE_SIZE = 25;

/**
 * Takip kartı ayrıntısı (WEB-187; tasarım §6.3, D2): solda not yazma ve birleşik zaman çizelgesi (notlar + geçmiş,
 * yeniden eskiye), sağda kaydın alanları (`If-Match`; 412 → bayat bandı + "Güncel hâlini yükle"), etkinlik kartı
 * (silinmiş/iptal bandı) ve kaydı silme (kendi açtığı ya da yönetici; ipucu, Go denetler). Her yazmadan sonra sayfa
 * verisi yenilenir (`router.refresh()`): yeni ETag ve zaman çizelgesinin ilk sayfası sunucudan gelir.
 */
export function ItemDetail({
  orgId,
  item,
  etag,
  timeline,
  assignees,
  canDelete,
}: {
  orgId: string;
  item: PipelineItemDTO;
  etag?: string;
  timeline: CursorPage<PipelineTimelineEntryDTO>;
  assignees: readonly Assignee[];
  canDelete: boolean;
}) {
  const t = useTranslations('company.pipeline');
  const router = useRouter();
  const version = useEtagVersion(etag);
  const paths = orgPanelPaths('company', orgId);
  return (
    <div className="grid min-w-0 items-start gap-6 min-[1100px]:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-labelledby="takip-zaman" className="flex min-w-0 flex-col gap-4">
        <BolumBasligi id="takip-zaman">{t('timeline.title')}</BolumBasligi>
        <div className={panelKartClassName}>
          <h3 className="m-0 mb-3 text-[15px] leading-[22px] font-bold">{t('notes.title')}</h3>
          <NoteComposer
            id="takip-not"
            orgId={orgId}
            itemId={item.item_id}
            onAdded={() => router.refresh()}
          />
        </div>
        <Timeline orgId={orgId} itemId={item.item_id} first={timeline} assignees={assignees} />
      </section>
      <aside aria-labelledby="takip-kayit" className="flex min-w-0 flex-col gap-4">
        <div className={cn(panelKartClassName, 'flex flex-col gap-4')}>
          <BolumBasligi id="takip-kayit">{t('fields.title')}</BolumBasligi>
          <StaleBand stale={version.stale} onReload={() => router.refresh()} />
          <PipelineFieldsForm
            key={version.generation}
            id="takip-alanlar"
            orgId={orgId}
            item={item}
            send={version.send}
            assignees={assignees}
            compact
            onSaved={() => router.refresh()}
          />
        </div>
        <EventCard orgId={orgId} item={item} />
        {canDelete ? (
          <div className={cn(panelKartClassName, 'flex flex-col items-start gap-2')}>
            <p className={ikincilClassName}>{t('delete.hint')}</p>
            <OnayPenceresi
              trigger={t('delete.action')}
              title={t('delete.title')}
              body={t('delete.body')}
              confirm={t('delete.confirm')}
              cancel={t('delete.cancel')}
              run={async () => okData(await deletePipelineItem(orgId, item.item_id))}
              onDone={() => router.push(paths.company.pipeline)}
            />
          </div>
        ) : null}
      </aside>
    </div>
  );
}

/** Etkinlik kartı (canlı okuma; silinmişse başlığın anlık kopyası ve "Etkinlik silindi" bandı). */
function EventCard({ orgId, item }: { orgId: string; item: PipelineItemDTO }) {
  const t = useTranslations('company.pipeline');
  const tEvents = useTranslations('events');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId);
  const { event, host } = item;
  const hostHref = host.slug ? orgPath(host.kind, host.slug) : undefined;
  const category = EVENT_CATEGORIES.find((c) => c === event?.category);
  return (
    <section
      aria-labelledby="takip-etkinlik"
      className={cn(panelKartClassName, 'flex flex-col gap-3')}
    >
      <BolumBasligi id="takip-etkinlik">
        {event ? t('event.title') : t('event.hostTitle')}
      </BolumBasligi>
      {event?.deleted ? <PanelBant ton="uyari">{t('event.deleted')}</PanelBant> : null}
      {event?.status === 'cancelled' ? (
        <PanelBant ton="uyari">{t('event.cancelled')}</PanelBant>
      ) : null}
      {event ? (
        <div className="flex items-start gap-3">
          {event.starts_at ? (
            <TakvimYapragi date={event.starts_at} timeZone={PIPELINE_TIME_ZONE} size="sm" />
          ) : null}
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 font-semibold">{event.title}</p>
            {event.starts_at ? (
              <p className={ikincilClassName}>
                {event.ends_at
                  ? format.dateTimeRange(new Date(event.starts_at), new Date(event.ends_at), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: PIPELINE_TIME_ZONE,
                    })
                  : format.dateTime(new Date(event.starts_at), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: PIPELINE_TIME_ZONE,
                    })}
              </p>
            ) : null}
            {event.status === 'completed' ? <DurumCipi>{t('event.completed')}</DurumCipi> : null}
          </div>
        </div>
      ) : null}
      <TanimListesi duzen="dar">
        <div>
          <dt>{t(`event.host.${host.kind}`)}</dt>
          <dd>
            {hostHref ? (
              <Link
                href={hostHref}
                target="_blank"
                rel="noopener noreferrer"
                className={baglantiClassName}
              >
                {host.name}
                <span className="sr-only">{` (${t('newTab')})`}</span>
              </Link>
            ) : (
              host.name
            )}
            {host.university ? (
              <span className={ikincilClassName}>{host.university.name}</span>
            ) : null}
            {host.claimed === false ? (
              <span className={ikincilClassName}>{t('event.unclaimed')}</span>
            ) : null}
          </dd>
        </div>
        {event?.live && (category || event.category) ? (
          <div>
            <dt>{t('event.category')}</dt>
            <dd>{category ? tEvents(`categories.${category}`) : event.category}</dd>
          </div>
        ) : null}
        {event?.live && event.city ? (
          <div>
            <dt>{t('event.city')}</dt>
            <dd>{event.city}</dd>
          </div>
        ) : null}
      </TanimListesi>
      {event?.live && event.event_id ? (
        <p className="m-0 flex flex-wrap gap-x-4">
          {event.starts_at ? (
            <Link
              href={{
                pathname: paths.company.calendar,
                query: { tarih: event.starts_at.slice(0, 7), [SELECTED_PARAM]: event.event_id },
              }}
              className={baglantiClassName}
            >
              {t('event.onCalendar')}
            </Link>
          ) : null}
          {event.slug ? (
            <Link
              href={eventPath(event.event_id, event.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className={baglantiClassName}
            >
              {t('event.page')}
              <ExternalLinkIcon aria-hidden="true" className="ml-1 size-4" />
              <span className="sr-only">{` (${t('newTab')})`}</span>
            </Link>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}

/**
 * Birleşik zaman çizelgesi: not (yazan, tür, isteğe bağlı görüşme günü, metin; `can_delete` ise "Notu sil") ve
 * geçmiş satırı ("Ayşe K. aşamayı Görüşülüyor yaptı"). Sistem satırları "Koro". Devamı istemcide ham istekle.
 */
function Timeline({
  orgId,
  itemId,
  first,
  assignees,
}: {
  orgId: string;
  itemId: string;
  first: CursorPage<PipelineTimelineEntryDTO>;
  assignees: readonly Assignee[];
}) {
  const t = useTranslations('company.pipeline');
  const pages = useCursorPages(first, (cursor) =>
    listPipelineItemTimeline(orgId, itemId, { limit: TIMELINE_PAGE_SIZE, cursor }, NO_STORE),
  );
  if (pages.items.length === 0) {
    return <p className={ikincilClassName}>{t('timeline.empty')}</p>;
  }
  return (
    <>
      <ol aria-label={t('timeline.title')} className="m-0 flex list-none flex-col gap-3 p-0">
        {pages.items.map((entry) => (
          <TimelineEntry
            key={entry.entry_id}
            orgId={orgId}
            itemId={itemId}
            entry={entry}
            assignees={assignees}
          />
        ))}
      </ol>
      <LoadMore pages={pages} />
    </>
  );
}

function TimelineEntry({
  orgId,
  itemId,
  entry,
  assignees,
}: {
  orgId: string;
  itemId: string;
  entry: PipelineTimelineEntryDTO;
  assignees: readonly Assignee[];
}) {
  const t = useTranslations('company.pipeline');
  const format = useFormatter();
  const now = useNow();
  const router = useRouter();
  const actor =
    entry.actor?.display_name || (entry.system ? t('timeline.koro') : t('timeline.formerMember'));
  const when = (
    <time dateTime={entry.created_at} className={ikincilClassName}>
      {format.relativeTime(new Date(entry.created_at), now)}
    </time>
  );
  if (entry.type === 'note') {
    const kind = isNoteKind(entry.kind) ? entry.kind : 'note';
    return (
      <li className={cn(panelKartClassName, 'flex flex-col gap-2')}>
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{actor}</span>
          <DurumCipi>{t(`noteKinds.${kind}`)}</DurumCipi>
          {when}
        </p>
        {entry.occurred_on ? (
          <p className={ikincilClassName}>
            {t('timeline.occurredOn', {
              date: format.dateTime(new Date(`${entry.occurred_on}T12:00:00Z`), {
                dateStyle: 'medium',
                timeZone: 'UTC',
              }),
            })}
          </p>
        ) : null}
        <p className="m-0 panel-govde break-words whitespace-pre-wrap">{entry.body}</p>
        {entry.can_delete ? (
          <div>
            <OnayPenceresi
              trigger={t('timeline.deleteNote')}
              triggerAppearance={{ variant: 'ghost', size: 'sm' }}
              title={t('timeline.deleteNoteTitle')}
              body={t('timeline.deleteNoteBody')}
              confirm={t('timeline.deleteNoteConfirm')}
              cancel={t('delete.cancel')}
              run={async () => okData(await deletePipelineNote(orgId, itemId, entry.entry_id))}
              onDone={() => router.refresh()}
            />
          </div>
        ) : null}
      </li>
    );
  }
  const stage = (value: string | undefined) => (isStage(value) ? t(`stages.${value}`) : '—');
  const personName = (id: string | undefined) =>
    assignees.find((a) => a.userId === id)?.name ?? t('timeline.someone');
  const day = (value: string | undefined) =>
    value
      ? format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })
      : '';
  const key = activityKey(entry);
  const text = t(`timeline.activity.${key}` as 'timeline.activity.other', {
    actor,
    from: stage(entry.from_value),
    to: stage(entry.to_value),
    person: personName(entry.ref?.kind === 'user' ? entry.ref.id : undefined),
    date: day(entry.to_value),
  });
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 px-1 panel-govde-kucuk">
      <span>{text}</span>
      {when}
    </li>
  );
}
