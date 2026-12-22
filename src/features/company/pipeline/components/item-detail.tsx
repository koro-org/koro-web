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
import { FieldError } from '@/components/ui/field';
import { buttonVariants } from '@/components/ui/button';
import { AnswerChip } from '@/features/club-inquiries/components/answer-chip';
import { WriteToHost } from '@/features/club-inquiries/components/write-to-host';
import { type InquiryAccess, isInquiryHost } from '@/features/club-inquiries/model';
import { EVENT_CATEGORIES } from '@/features/events/filters';
import { SELECTED_PARAM } from '@/features/company/calendar/model';
import { eventPath, orgPath } from '@/features/public/paths';
import { ORDER_STATUS_TONE } from '@/features/purchases/components/order-list';
import { Link, useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import {
  deletePipelineItem,
  deletePipelineNote,
  listPipelineItemTimeline,
  updatePipelineItem,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type {
  PipelineItemDTO,
  PipelineOrderDTO,
  PipelineTimelineEntryDTO,
} from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import type { Assignee } from '../assignees';
import {
  activityKey,
  isKoroEntry,
  isNoteKind,
  isStage,
  PIPELINE_TIME_ZONE,
  suggestsWon,
} from '../model';
import { NoteComposer, PipelineFieldsForm, StaleBand } from './pipeline-forms';

/** Zaman çizelgesi sayfa boyu. */
export const TIMELINE_PAGE_SIZE = 25;

/**
 * İzleme kaydı ayrıntısı (WEB-187; tasarım §6.3, D2): solda not yazma ve birleşik zaman çizelgesi (notlar + geçmiş,
 * yeniden eskiye), sağda kaydın alanları (`If-Match`; 412 → bayat bandı + "Güncel hâlini yükle"), etkinlik kartı
 * (silinmiş/iptal bandı), Siparişler (WEB-188, BE-288: yalnız yöneticide gelir; ödenmiş sipariş varsa ve kayıt
 * açıksa "Anlaşıldı olarak işaretle" önerisi, `If-Match`), kulüple yazışma (WEB-189: talebin durumu ya da "Kulübe yaz";
 * yalnız yazışma açıkken) ve kaydı silme (kendi açtığı ya da yönetici; ipucu, Go
 * denetler). Her yazmadan sonra sayfa verisi yenilenir (`router.refresh()`): yeni ETag ve zaman çizelgesinin ilk
 * sayfası sunucudan gelir.
 */
export function ItemDetail({
  orgId,
  item,
  etag,
  timeline,
  assignees,
  canDelete,
  inquiries,
}: {
  orgId: string;
  item: PipelineItemDTO;
  etag?: string;
  timeline: CursorPage<PipelineTimelineEntryDTO>;
  assignees: readonly Assignee[];
  canDelete: boolean;
  /** Kurumlar arası yazışma açıksa yazabilme ipucu (WEB-189); kapalıyken yok. */
  inquiries?: InquiryAccess;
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
        <Timeline
          orgId={orgId}
          itemId={item.item_id}
          first={timeline}
          assignees={assignees}
          host={item.host.name}
          inquiries={Boolean(inquiries)}
          {...(item.orders ? { orders: item.orders } : {})}
        />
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
        {inquiries ? (
          <InquiryCard
            orgId={orgId}
            item={item}
            access={inquiries}
            onSent={() => router.refresh()}
          />
        ) : null}
        {item.orders ? (
          <OrdersCard
            orgId={orgId}
            item={item}
            orders={item.orders}
            send={version.send}
            onWon={() => router.refresh()}
          />
        ) : null}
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
 * Kulüple yazışma (WEB-189): kaydın etkinliği (etkinliksiz kayıtta kurum) için gönderilen talebin durumu ya da "Kulübe
 * yaz"; yanıt geldiyse başlıkta rozeti. Talep kaydın kendi verisindedir, ayrıca okunmaz (WEB-203). Yayında olmayan etkinlik hakkında yeni talep açılamaz (Go 422): yalnız var olan talep ve nedeni gösterilir.
 */
function InquiryCard({
  orgId,
  item,
  access,
  onSent,
}: {
  orgId: string;
  item: PipelineItemDTO;
  access: InquiryAccess;
  onSent: () => void;
}) {
  const t = useTranslations('company.pipeline.inquiry');
  const { event, host } = item;
  if (!isInquiryHost(host.kind)) return null;
  if (event && !event.event_id) return null;
  const eventClosed = event && (!event.live || event.status === 'cancelled');
  return (
    <section
      aria-labelledby="takip-yazisma"
      className={cn(panelKartClassName, 'flex flex-col gap-3')}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <BolumBasligi id="takip-yazisma">{t(`title.${host.kind}`)}</BolumBasligi>
        <AnswerChip inquiry={item.inquiry} />
      </div>
      <WriteToHost
        orgId={orgId}
        host={{ kind: host.kind, managed: host.claimed !== false }}
        target={event?.event_id ? { event_id: event.event_id } : { host_org_id: host.org_id }}
        access={eventClosed ? 'event' : access}
        known={item.inquiry ?? null}
        onSent={onSent}
      />
    </section>
  );
}

/**
 * Siparişler (WEB-188; BE-288 `getPipelineItem.orders`, en çok 20, yeniden eskiye; yalnız yönetici: recruiter'da alan
 * yok, kart çizilmez): sipariş no (sipariş ayrıntısına), durum, tutar (Go'nun kuruşu, `formatMoney`) ve verildiği gün.
 * Kayıt açıkken ödenmiş sipariş varsa öneri: "Anlaşıldı olarak işaretle" (Go aşamayı kendiliğinden değiştirmez; kullanıcı
 * onaylar, `If-Match`; 412'de alan kartının bayat bandı çıkar).
 */
function OrdersCard({
  orgId,
  item,
  orders,
  send,
  onWon,
}: {
  orgId: string;
  item: PipelineItemDTO;
  orders: readonly PipelineOrderDTO[];
  send: EtagVersion['send'];
  onWon: () => void;
}) {
  const t = useTranslations('company.pipeline.orders');
  const tStatus = useTranslations('purchases.orderStatuses');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId);
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const markWon = async () => {
    const result = await action.run(async () =>
      okData(
        await send((headers) =>
          updatePipelineItem(orgId, item.item_id, { stage: 'won' }, { headers }),
        ),
      ),
    );
    if (result.ok) onWon();
  };
  return (
    <section
      aria-labelledby="takip-siparisler"
      className={cn(panelKartClassName, 'flex flex-col gap-3')}
    >
      <BolumBasligi id="takip-siparisler">{t('title')}</BolumBasligi>
      {suggestsWon(item) ? (
        <div className="flex flex-col items-start gap-2 rounded-xl bg-muted px-3 py-2.5">
          <p className="m-0">{t('paidHint')}</p>
          <button
            type="button"
            onClick={() => void markWon()}
            aria-disabled={action.blocked || undefined}
            className={buttonVariants({ size: 'sm' })}
          >
            {action.pending ? t('markingWon') : t('markWon')}
          </button>
          {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
        </div>
      ) : null}
      {orders.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {orders.map((order) => (
            <li key={order.order_id} className="flex min-w-0 flex-col gap-1">
              <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link href={paths.company.order(order.order_id)} className={baglantiClassName}>
                  {t('orderNo', { no: order.order_no })}
                </Link>
                <DurumCipi ton={ORDER_STATUS_TONE[order.status] ?? 'notr'}>
                  {tStatus.has(order.status as never)
                    ? tStatus(order.status as never)
                    : order.status}
                </DurumCipi>
              </p>
              <p className={ikincilClassName}>
                <span className="tabular-nums">
                  {formatMoney(order.total_amount, order.currency)}
                </span>
                {' · '}
                <time dateTime={order.placed_at}>
                  {format.dateTime(new Date(order.placed_at), {
                    dateStyle: 'medium',
                    timeZone: PIPELINE_TIME_ZONE,
                  })}
                </time>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className={ikincilClassName}>{t('none')}</p>
      )}
    </section>
  );
}

/**
 * Birleşik zaman çizelgesi: not (yazan, tür, isteğe bağlı görüşme günü, metin; `can_delete` ise "Notu sil") ve
 * geçmiş satırı ("Ayşe K. aşamayı Görüşülüyor yaptı"). Koro'nun kendi satırları (BE-288: sipariş, etkinlik iptali ya da
 * tarih değişikliği, sorumlunun ayrılması) "Koro" etiketiyle; sipariş satırı yöneticide sipariş ayrıntısına bağlanır
 * (`orders` yalnız yöneticide gelir), iş birliği talebinin satırı yazışma açıkken talebe (WEB-189). Devamı istemcide ham istekle.
 */
function Timeline({
  orgId,
  itemId,
  first,
  assignees,
  host,
  inquiries,
  orders,
}: {
  orgId: string;
  itemId: string;
  first: CursorPage<PipelineTimelineEntryDTO>;
  assignees: readonly Assignee[];
  /** Kaydın kurumu (talep satırlarında adı yazılır). */
  host: string;
  inquiries: boolean;
  orders?: readonly PipelineOrderDTO[];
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
            host={host}
            inquiries={inquiries}
            {...(orders ? { orders } : {})}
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
  host,
  inquiries,
  orders,
}: {
  orgId: string;
  itemId: string;
  entry: PipelineTimelineEntryDTO;
  assignees: readonly Assignee[];
  host: string;
  inquiries: boolean;
  orders?: readonly PipelineOrderDTO[];
}) {
  const t = useTranslations('company.pipeline');
  const format = useFormatter();
  const now = useNow();
  const router = useRouter();
  const koro = isKoroEntry(entry);
  const actor =
    entry.actor?.display_name || (koro ? t('timeline.koro') : t('timeline.formerMember'));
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
  // Yalnız gün değeri biçimlenir (aşama kodu gibi öteki değerler `date`'e girmez; geçersiz tarih biçimleyiciyi düşürür).
  const day = (value: string | undefined) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })
      : '';
  const moment = (value: string | undefined) =>
    value && !Number.isNaN(Date.parse(value))
      ? format.dateTime(new Date(value), {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: PIPELINE_TIME_ZONE,
        })
      : '';
  const key = activityKey(entry);
  const rescheduled = entry.kind === 'event_rescheduled';
  const text = t(`timeline.activity.${key}` as 'timeline.activity.other', {
    actor,
    from: rescheduled ? moment(entry.from_value) : stage(entry.from_value),
    to: rescheduled ? moment(entry.to_value) : stage(entry.to_value),
    person: personName(entry.ref?.kind === 'user' ? entry.ref.id : undefined),
    date: day(entry.to_value),
    host,
  });
  const orderId = entry.ref?.kind === 'order' ? entry.ref.id : undefined;
  const inquiryId = inquiries && entry.ref?.kind === 'inquiry' ? entry.ref.id : undefined;
  const order = orderId ? orders?.find((o) => o.order_id === orderId) : undefined;
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-1 panel-govde-kucuk">
      {koro && entry.kind !== 'created' ? (
        <DurumCipi ton="vurgu">{t('timeline.koro')}</DurumCipi>
      ) : null}
      <span>{text}</span>
      {orderId && orders ? (
        <Link
          href={orgPanelPaths('company', orgId).company.order(orderId)}
          className={baglantiClassName}
        >
          {order ? t('orders.orderNo', { no: order.order_no }) : t('timeline.openOrder')}
        </Link>
      ) : null}
      {inquiryId ? (
        <Link
          href={orgPanelPaths('company', orgId).company.clubInquiry(inquiryId)}
          prefetch={false}
          className={baglantiClassName}
        >
          {t('timeline.openInquiry')}
        </Link>
      ) : null}
      {when}
    </li>
  );
}
