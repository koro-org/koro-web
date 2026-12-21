import { addDays } from '@/components/koro/dates';
import type { DurumTonu } from '@/components/koro/panel/panel-p2';
import { enumParam, type SearchParams } from '@/features/org/list';
import type {
  ListPipelineItemsParams,
  PipelineItemDTO,
  PipelineStageCountsDTO,
  PipelineTimelineEntryDTO,
  UpdatePipelineItemInputBody,
} from '@/lib/api/generated/model';

/**
 * Şirketin izleme kayıtları (WEB-187; tasarım `docs/design/sirket-takvim-takip-2026-12-21.md` §3.2, §6.3; sözleşme
 * BE-286 `listPipelineItems` …). Saf: aşamalar ve tonları, adres okuma (pano/liste, süzgeçler), Go sorgusu, pano
 * sütunlarının sırası, zaman çizelgesi satırının çeviri anahtarı. Yetki kararı yok: Go denetler.
 */
export const PIPELINE_TIME_ZONE = 'Europe/Istanbul';

/** Sabit beş aşama (K2): üçü açık, ikisi kapalı. Sıra panonun sütun sırasıdır. */
export const PIPELINE_STAGES = ['interested', 'contacted', 'negotiating', 'won', 'lost'] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];
export const OPEN_STAGES: readonly PipelineStage[] = ['interested', 'contacted', 'negotiating'];
export const CLOSED_STAGES: readonly PipelineStage[] = ['won', 'lost'];
export const isClosedStage = (stage: string) =>
  (CLOSED_STAGES as readonly string[]).includes(stage);

/** Aşamanın çip tonu (tasarım S7, Semih E80): renk tek başına anlam taşımaz, çipte aşamanın adı yazar. */
export const STAGE_TONE: Record<PipelineStage, DurumTonu> = {
  interested: 'notr',
  contacted: 'vurgu',
  negotiating: 'uyari',
  won: 'basari',
  lost: 'hata',
};

/** Vazgeçme nedenleri (isteğe bağlı; yalnız Vazgeçildi aşamasında). */
export const LOST_REASONS = [
  'budget',
  'timing',
  'no_response',
  'club_declined',
  'audience_mismatch',
  'other',
] as const;
export type LostReason = (typeof LOST_REASONS)[number];

/** Not türleri: platform dışındaki iletişim de kayda geçer. */
export const NOTE_KINDS = ['note', 'call', 'email', 'meeting'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

/** Not ve sonraki adım sınırları (Go: karakter; sözleşmedeki `maxLength` bayt sınırıdır). */
export const NOTE_MAX = 2000;
export const NEXT_STEP_MAX = 200;

/** Kapalı sütunlarda gösterilen pencere (tasarım §6.3: "yalnız son 90 gün"). */
export const CLOSED_WINDOW_DAYS = 90;

/** Pano isteğinde okunan en çok kayıt (Go sınırı 100); fazlası için listeye yönlendirilir. */
export const BOARD_LIMIT = 100;

/** Adres parametreleri (Türkçe; kişisel veri yok). */
export const PIPELINE_VIEW_PARAM = 'gorunum';
export const ASSIGNEE_PARAM = 'sorumlu';
export const DUE_PARAM = 'adim';
/** Tasarım §6.4'teki Bekleyenler bağlantısı `gecikmis=1` yazar: `adim=gecikmis` ile aynı. */
export const OVERDUE_ALIAS_PARAM = 'gecikmis';
export const STAGE_PARAM = 'asama';
export const SORT_PARAM = 'sirala';

export const PIPELINE_VIEWS = ['pano', 'liste'] as const;
export type PipelineView = (typeof PIPELINE_VIEWS)[number];

export const ASSIGNEE_VALUES = { ben: 'me', sahipsiz: 'none' } as const;
export const DUE_VALUES = { gecikmis: 'overdue', bugun: 'today', hafta: 'week' } as const;
export const SORT_VALUES = {
  'son-hareket': 'last_activity',
  'sonraki-adim': 'next_step_on',
  'etkinlik-tarihi': 'event_starts_at',
} as const;

export type AssigneeKey = keyof typeof ASSIGNEE_VALUES;
export type DueKey = keyof typeof DUE_VALUES;
export type SortKey = keyof typeof SORT_VALUES;

export const ASSIGNEE_KEYS = Object.keys(ASSIGNEE_VALUES) as AssigneeKey[];
export const DUE_KEYS = Object.keys(DUE_VALUES) as DueKey[];
export const SORT_KEYS = Object.keys(SORT_VALUES) as SortKey[];

/** Süzgeçler (adresteki Türkçe değerler). Aşama ve sıralama yalnız listede; panoda sütunlar aşamadır. */
export type PipelineFilters = {
  assignee?: AssigneeKey;
  due?: DueKey;
  stage?: PipelineStage;
  sort?: SortKey;
};

export type PipelineParams = { view: PipelineView; filters: PipelineFilters };

const compact = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

/** Adresin okunuşu; bilinmeyen değer yok sayılır. Panoda aşama ve sıralama süzgeci yoktur. */
export function readPipelineParams(search: SearchParams): PipelineParams {
  const view = enumParam(search, PIPELINE_VIEW_PARAM, PIPELINE_VIEWS) ?? 'pano';
  const overdueAlias = enumParam(search, OVERDUE_ALIAS_PARAM, ['1']) ? 'gecikmis' : undefined;
  const filters = compact({
    assignee: enumParam(search, ASSIGNEE_PARAM, ASSIGNEE_KEYS),
    due: enumParam(search, DUE_PARAM, DUE_KEYS) ?? overdueAlias,
    ...(view === 'liste'
      ? {
          stage: enumParam(search, STAGE_PARAM, PIPELINE_STAGES),
          sort: enumParam(search, SORT_PARAM, SORT_KEYS),
        }
      : {}),
  });
  return { view, filters };
}

export const hasPipelineFilters = (filters: PipelineFilters) =>
  Boolean(filters.assignee || filters.due || filters.stage);

/** Adres sorgusu (varsayılan görünüm Pano yazılmaz). */
export function pipelineQuery({ view, filters }: PipelineParams): Record<string, string> {
  const query: Record<string, string> = {};
  if (view !== 'pano') query[PIPELINE_VIEW_PARAM] = view;
  if (filters.assignee) query[ASSIGNEE_PARAM] = filters.assignee;
  if (filters.due) query[DUE_PARAM] = filters.due;
  if (filters.stage) query[STAGE_PARAM] = filters.stage;
  if (filters.sort) query[SORT_PARAM] = filters.sort;
  return query;
}

/** Go sorgusu (sayfa boyu ve imleç hariç). */
export function pipelineListParams(filters: PipelineFilters): ListPipelineItemsParams {
  return compact({
    ...(filters.stage ? { stage: [filters.stage] } : {}),
    assignee: filters.assignee ? ASSIGNEE_VALUES[filters.assignee] : undefined,
    due: filters.due ? DUE_VALUES[filters.due] : undefined,
    sort: filters.sort ? SORT_VALUES[filters.sort] : undefined,
  });
}

/** Sütun içi sıra (tasarım §6.3): sonraki adım tarihi (boş en sonda), sonra son hareket (yeniden eskiye). */
export function compareBoardItems(a: PipelineItemDTO, b: PipelineItemDTO): number {
  const an = a.next_step_on ?? '';
  const bn = b.next_step_on ?? '';
  if (an !== bn) {
    if (!an) return 1;
    if (!bn) return -1;
    return an < bn ? -1 : 1;
  }
  return b.last_activity_at.localeCompare(a.last_activity_at);
}

/** Kapalı kayıt pencerede mi (kapanışı son 90 gün içinde). */
export function recentlyClosed(item: PipelineItemDTO, today: string): boolean {
  if (!item.closed_at) return true;
  return item.closed_at.slice(0, 10) >= addDays(today, -CLOSED_WINDOW_DAYS);
}

export type BoardColumns = Record<PipelineStage, PipelineItemDTO[]>;

/** Kayıtları aşama sütunlarına dağıtır (sıralı); kapalı sütunlar son 90 günle sınırlı. */
export function boardColumns(items: readonly PipelineItemDTO[], today: string): BoardColumns {
  const columns = Object.fromEntries(
    PIPELINE_STAGES.map((stage) => [stage, [] as PipelineItemDTO[]]),
  ) as BoardColumns;
  for (const item of items) {
    if (isClosedStage(item.stage) && !recentlyClosed(item, today)) continue;
    columns[item.stage].push(item);
  }
  for (const stage of PIPELINE_STAGES) columns[stage].sort(compareBoardItems);
  return columns;
}

/** Taşımadan sonra sayaçlar (Go sayısı yerinde güncellenir; sayfa yenilenince Go'nunki gelir). */
export function moveCounts(
  counts: PipelineStageCountsDTO | undefined,
  from: PipelineStage,
  to: PipelineStage,
): PipelineStageCountsDTO | undefined {
  if (!counts || from === to) return counts;
  return { ...counts, [from]: Math.max(0, counts[from] - 1), [to]: counts[to] + 1 };
}

/** Sorumlunun baş harfleri ("Ayşe K." → "AK"); ad yoksa boş. */
export function initials(displayName: string | undefined): string {
  if (!displayName) return '';
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase('tr') ?? '')
    .join('');
}

/** Kaydın başlığı: etkinlik adı ya da (etkinliksiz kayıtta) kurumun adı. */
export const itemTitle = (item: Pick<PipelineItemDTO, 'event' | 'host'>) =>
  item.event?.title ?? item.host.name;

/** Kurum satırı: "Kulüp · Üniversite (kısa ad)". */
export function hostLine(item: Pick<PipelineItemDTO, 'host'>): string {
  const university = item.host.university;
  const uni = university ? (university.short_name ?? university.name) : undefined;
  return [item.host.name, uni].filter(Boolean).join(' · ');
}

/** Zaman çizelgesi etkinlik türleri (bilinmeyen tür genel satırla yazılır). */
export const ACTIVITY_KINDS = [
  'created',
  'stage_changed',
  'reopened',
  'assigned',
  'unassigned',
  'next_step_set',
  'note_deleted',
  'order_placed',
  'order_cancelled',
  'event_cancelled',
  'event_rescheduled',
  'assignee_left',
  'inquiry_sent',
  'inquiry_answered',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const isStage = (value: string | undefined): value is PipelineStage =>
  Boolean(value && (PIPELINE_STAGES as readonly string[]).includes(value));

export const isNoteKind = (value: string): value is NoteKind =>
  (NOTE_KINDS as readonly string[]).includes(value);

/**
 * Koro'nun kendi satırları (BE-288; aktörsüz, `system: true`): zaman çizelgesinde "Koro" etiketiyle yazılır. Öteki
 * türlerde aktörsüz satır silinmiş bir hesabındır; yalnız sistemin açtığı kayıt (`created`, sipariş verilince) Koro'dur.
 */
export const KORO_KINDS: readonly string[] = [
  'order_placed',
  'order_cancelled',
  'event_cancelled',
  'event_rescheduled',
  'assignee_left',
  'inquiry_answered',
];

export const isKoroEntry = (entry: Pick<PipelineTimelineEntryDTO, 'kind' | 'system' | 'actor'>) =>
  entry.system && !entry.actor && (KORO_KINDS.includes(entry.kind) || entry.kind === 'created');

/**
 * Zaman çizelgesi etkinlik satırının çeviri anahtarı (`company.pipeline.timeline.activity.<anahtar>`). Tarih
 * değişikliğinde yeni değer boşsa "kaldırdı" anahtarı; süresi dolan sipariş (`order_cancelled` → `expired`) ayrı;
 * tarihi değişen etkinlikte yeni başlangıç yoksa tarihsiz metin; talebin yanıtı kabul ve ret olarak ayrı (WEB-189); bilinmeyen tür `other`.
 */
export function activityKey(
  entry: Pick<PipelineTimelineEntryDTO, 'kind' | 'to_value' | 'from_value'>,
): string {
  const kind = (ACTIVITY_KINDS as readonly string[]).includes(entry.kind) ? entry.kind : 'other';
  if (kind === 'next_step_set' && !entry.to_value) return 'next_step_cleared';
  if (kind === 'order_cancelled' && entry.to_value === 'expired') return 'order_expired';
  if (kind === 'event_rescheduled' && entry.to_value) {
    return entry.from_value ? 'event_rescheduled_from' : 'event_rescheduled_to';
  }
  if (kind === 'inquiry_answered') {
    if (entry.to_value === 'accepted') return 'inquiry_accepted';
    if (entry.to_value === 'declined') return 'inquiry_declined';
  }
  return kind;
}

/** Siparişin ödendiği durumlar (BE-288 önerisi: ödenen siparişin kaydı "Anlaşıldı" yapılabilir). */
export const PAID_ORDER_STATUSES: readonly string[] = ['paid', 'in_fulfilment', 'completed'];

/** Açık kayıtta ödenmiş sipariş varsa "Anlaşıldı olarak işaretle" önerisi (kullanıcı onaylar; Go değiştirmez). */
export const suggestsWon = (item: Pick<PipelineItemDTO, 'stage' | 'orders'>) =>
  !isClosedStage(item.stage) &&
  (item.orders ?? []).some((order) => PAID_ORDER_STATUSES.includes(order.status));

/**
 * Düzenleme formunun değerlerinden PATCH gövdesi: yalnız değişen alanlar; boş dize alanı boşaltır (Go sözleşmesi).
 * Vazgeçme nedeni yalnız aşama Vazgeçildi iken gider. Değişiklik yoksa `null` (Go boş PATCH'e 422 verir).
 */
export type ItemFields = {
  stage: PipelineStage;
  lost_reason: '' | LostReason;
  assignee_user_id: string;
  next_step: string;
  next_step_on: string;
};

export function itemFieldsOf(item: PipelineItemDTO): ItemFields {
  return {
    stage: item.stage,
    lost_reason: item.lost_reason ?? '',
    assignee_user_id: item.assignee?.user_id ?? '',
    next_step: item.next_step ?? '',
    next_step_on: item.next_step_on ?? '',
  };
}

export function patchBody(
  before: ItemFields,
  after: ItemFields,
): UpdatePipelineItemInputBody | null {
  const body: UpdatePipelineItemInputBody = {};
  const nextStep = after.next_step.trim();
  if (after.stage !== before.stage) body.stage = after.stage;
  if (after.assignee_user_id !== before.assignee_user_id) {
    body.assignee_user_id = after.assignee_user_id;
  }
  if (nextStep !== before.next_step) body.next_step = nextStep;
  if (after.next_step_on !== before.next_step_on) body.next_step_on = after.next_step_on;
  if (after.stage === 'lost' && after.lost_reason !== before.lost_reason) {
    body.lost_reason = after.lost_reason;
  }
  return Object.keys(body).length > 0 ? body : null;
}
