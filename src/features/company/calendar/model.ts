import { addDays, dayKey } from '@/components/koro/dates';
import { EVENT_CATEGORIES, EVENT_FORMATS } from '@/features/events/filters';
import { enumParam, type SearchParams } from '@/features/org/list';
import {
  CATEGORY_PARAM,
  CITY_PARAM,
  CLUB_PARAM,
  compactFilters,
  filterText,
  filterUuid,
  FORMAT_PARAM,
  SEARCH_MIN_LENGTH,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import type { EventCardDTO, ListEventsCategory, ListEventsFormat } from '@/lib/api/generated/model';
import {
  listEventsQueryCityMax,
  listEventsQueryQMax,
} from '@/lib/api/generated/zod/events/events.zod';

/**
 * Şirket paneli etkinlik takvimi (WEB-186; tasarım `docs/design/sirket-takvim-takip-2026-12-21.md` §6.2). Saf: adres
 * okuma, görünüm penceresi (ay 42 gün, hafta 7 gün, liste ayın günleri), günlere gruplama ve gezinme adresleri. Günler
 * Türkiye saatinde (`listEvents`'in `YYYY-MM-DD` yorumu da Europe/Istanbul). Veri bugünkü `listEvents`'ten gelir
 * (yalnız yayımlanmış ve herkese açık etkinlikler); BE-287'nin `listCompanyCalendar`'ı gelince kaynak değişir, görünüm
 * kalır.
 */
export const CALENDAR_TIME_ZONE = 'Europe/Istanbul';

/** Adres parametreleri (Türkçe, kişisel olmayan değerler). Süzgeç adları public listelerle aynı. */
export const VIEW_PARAM = 'gorunum';
export const CALENDAR_DATE_PARAM = 'tarih';
export const SELECTED_PARAM = 'secili';
/** "Yalnız takiptekiler" (WEB-187): şirketin takip kaydı olan etkinlikler. */
export const TRACKED_PARAM = 'takipte';

export const CALENDAR_VIEWS = ['ay', 'hafta', 'liste'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

/** Gün hücresinde gösterilen en çok etkinlik; fazlası "+N daha". */
export const CELL_LIMIT = 3;

/** Takvim süzgeçleri (Go `listEvents` alanları; `club` kulüp adı, sunucuda org kimliklerine çevrilir). */
export type CalendarFilters = {
  university_id?: string;
  club?: string;
  category?: ListEventsCategory;
  format?: ListEventsFormat;
  city?: string;
  /** Yalnız takiptekiler (WEB-187; Go'ya gitmez, sayfa takip özetiyle süzer). */
  tracked?: '1';
};

/** Süzgeç alanı → adres parametresi. */
export const CALENDAR_FILTER_PARAMS = {
  university_id: UNIVERSITY_PARAM,
  club: CLUB_PARAM,
  category: CATEGORY_PARAM,
  format: FORMAT_PARAM,
  city: CITY_PARAM,
  tracked: TRACKED_PARAM,
} as const satisfies Record<keyof CalendarFilters, string>;

export type CalendarParams = {
  view: CalendarView;
  /** Görünümün dayandığı gün (YYYY-MM-DD). */
  anchor: string;
  filters: CalendarFilters;
  selected?: string;
};

const first = (raw: string | string[] | undefined) => (Array.isArray(raw) ? raw[0] : raw);

const MONTH = /^(\d{4})-(\d{2})$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `tarih`: "YYYY-MM" (ayın ilk günü) ya da gerçek bir "YYYY-MM-DD"; makul yıl dışı ya da biçim dışı → yok. */
export function readAnchor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const month = MONTH.exec(raw);
  const value = month ? `${raw}-01` : raw;
  const match = DAY.exec(value);
  if (!match) return undefined;
  const [year, m, d] = match.slice(1).map(Number) as [number, number, number];
  if (year < 2000 || year > 2100) return undefined;
  const date = new Date(Date.UTC(year, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? value : undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Adresin okunuşu. Go'nun reddedeceği değer yok sayılır (sayfa süzgeçsiz açılır); görünüm yoksa Ay (dar ekranda ay
 * görünümü kendiliğinden gün listesine döner: `CompanyCalendar`).
 */
export function readCalendarParams(search: SearchParams, today: string): CalendarParams {
  const selected = first(search[SELECTED_PARAM]);
  return {
    view: enumParam(search, VIEW_PARAM, CALENDAR_VIEWS) ?? 'ay',
    anchor: readAnchor(first(search[CALENDAR_DATE_PARAM])) ?? today,
    filters: compactFilters({
      university_id: filterUuid(search, UNIVERSITY_PARAM),
      club: filterText(search, CLUB_PARAM, { min: SEARCH_MIN_LENGTH, max: listEventsQueryQMax }),
      category: enumParam(search, CATEGORY_PARAM, EVENT_CATEGORIES),
      format: enumParam(search, FORMAT_PARAM, EVENT_FORMATS),
      city: filterText(search, CITY_PARAM, { max: listEventsQueryCityMax }),
      tracked: enumParam(search, TRACKED_PARAM, ['1'] as const),
    }),
    ...(selected && UUID.test(selected) ? { selected } : {}),
  };
}

export const hasFilters = (filters: CalendarFilters) => Object.keys(filters).length > 0;

/** Haftanın günü, Pazartesi = 0 … Pazar = 6 (Türkiye'de hafta Pazartesi başlar). */
export const weekdayIndex = (day: string) =>
  (new Date(Date.parse(`${day}T00:00:00Z`)).getUTCDay() + 6) % 7;

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;

/** Ayın ilk gününe `n` ay ekler ("YYYY-MM-01"). */
function addMonths(day: string, n: number): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7)) - 1 + n;
  const date = new Date(Date.UTC(year, month, 1));
  return date.toISOString().slice(0, 10);
}

const monthEnd = (day: string) => addDays(addMonths(monthStart(day), 1), -1);

/**
 * Görünümün penceresi: `from`..`to` (iki uç dahil) okunacak günler; `days` çizilecek günler sırasıyla; `period` başlıkta
 * adı geçen dönem (ayın günleri ya da haftanın günleri); `prev`/`next`/`current` gezinmenin `tarih` değerleri.
 */
export type CalendarWindow = {
  from: string;
  to: string;
  days: string[];
  period: { start: string; end: string };
  prev: string;
  next: string;
  current: string;
};

const range = (from: string, count: number) =>
  Array.from({ length: count }, (_, i) => addDays(from, i));

export function calendarWindow(view: CalendarView, anchor: string, today: string): CalendarWindow {
  if (view === 'hafta') {
    const start = addDays(anchor, -weekdayIndex(anchor));
    const end = addDays(start, 6);
    return {
      from: start,
      to: end,
      days: range(start, 7),
      period: { start, end },
      prev: addDays(start, -7),
      next: addDays(start, 7),
      current: addDays(today, -weekdayIndex(today)),
    };
  }
  const start = monthStart(anchor);
  const end = monthEnd(anchor);
  const month = (day: string) => day.slice(0, 7);
  const nav = {
    period: { start, end },
    prev: month(addMonths(start, -1)),
    next: month(addMonths(start, 1)),
    current: month(today),
  };
  if (view === 'liste') {
    const count = Number(end.slice(8, 10));
    return { from: start, to: end, days: range(start, count), ...nav };
  }
  // Ay: Pazartesi başlangıçlı 6 hafta (42 gün) tek istekte.
  const gridStart = addDays(start, -weekdayIndex(start));
  return { from: gridStart, to: addDays(gridStart, 41), days: range(gridStart, 42), ...nav };
}

/** Takvimde gösterilen etkinlik (izin listesi; kişisel veri yok: katılımcı, kayıt sayısı, kapak yok). */
export type CalendarEvent = {
  id: string;
  slug: string;
  title: string;
  summary?: string;
  startsAt: string;
  endsAt: string;
  /** Etkinliğin saat dilimi (saatler bununla yazılır). */
  timeZone: string;
  /** Başlangıç günü, Türkiye saatinde (ızgaradaki yeri). */
  day: string;
  category: string;
  format: EventCardDTO['format'];
  city?: string;
  locationName?: string;
  status: 'published' | 'completed' | 'cancelled';
  host: { orgId: string; kind: string; name: string; slug: string };
  /** Go'nun `targetable` bayrağı (03 k16): şirket kitle tanımında bu etkinliği adlandırabilir. */
  targetable: boolean;
};

const SHOWN_STATUSES: readonly string[] = ['published', 'completed', 'cancelled'];

/**
 * Takvim kartı. Yalnız **herkese açık** ve yayımlanmış (biten, iptal edilen dahil) etkinlik: oturumlu okuma üyesi
 * olunan kulübün `members`/`university` etkinliğini de döndürebilir, şirket takvimine girmez (tasarım §3.3).
 */
export function toCalendarEvent(dto: EventCardDTO): CalendarEvent | null {
  if (dto.visibility !== 'public' || !SHOWN_STATUSES.includes(dto.status)) return null;
  return {
    id: dto.event_id,
    slug: dto.slug,
    title: dto.title,
    ...(dto.summary ? { summary: dto.summary } : {}),
    startsAt: dto.starts_at,
    endsAt: dto.ends_at,
    timeZone: dto.display_timezone,
    day: dayKey(dto.starts_at, CALENDAR_TIME_ZONE),
    category: dto.category,
    format: dto.format,
    ...(dto.city ? { city: dto.city } : {}),
    ...(dto.location_name ? { locationName: dto.location_name } : {}),
    status: dto.status as CalendarEvent['status'],
    host: {
      orgId: dto.org.org_id,
      kind: dto.org.kind,
      name: dto.org.name,
      slug: dto.org.slug,
    },
    targetable: dto.targetable,
  };
}

/** Günlere gruplama (yalnız `days` içindekiler; gün içinde başlangıç sırası). Çok günlü etkinlik başladığı günde. */
export function groupByDay(
  events: readonly CalendarEvent[],
  days: readonly string[],
): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>(days.map((day) => [day, []]));
  const sorted = [...events].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.title.localeCompare(b.title),
  );
  for (const event of sorted) map.get(event.day)?.push(event);
  return map;
}

/** Adres sorgusu: görünüm, tarih ve süzgeçler (yalnız dolu olanlar). Varsayılan görünüm (Ay) yazılmaz. */
export function calendarQuery(
  params: Pick<CalendarParams, 'view' | 'filters'> & { date?: string },
): Record<string, string> {
  const query: Record<string, string> = {};
  if (params.view !== 'ay') query[VIEW_PARAM] = params.view;
  if (params.date) query[CALENDAR_DATE_PARAM] = params.date;
  for (const [field, param] of Object.entries(CALENDAR_FILTER_PARAMS)) {
    const value = params.filters[field as keyof CalendarFilters];
    if (value) query[param] = value;
  }
  return query;
}

/** Yol + sorgu dizgisi (sorgu boşsa yalnız yol). */
export function calendarHref(pathname: string, query: Record<string, string>): string {
  const search = new URLSearchParams(query).toString();
  return search ? `${pathname}?${search}` : pathname;
}

/** Görünümün `tarih` değeri: ay ve listede "YYYY-MM", haftada haftanın Pazartesi'si. */
export function viewDate(view: CalendarView, anchor: string): string {
  return view === 'hafta' ? addDays(anchor, -weekdayIndex(anchor)) : anchor.slice(0, 7);
}

/** Izgarada ok tuşlarıyla gezinme: sol/sağ bir gün, yukarı/aşağı bir hafta, Home/End haftanın başı/sonu. */
export function moveDay(day: string, key: string): string | undefined {
  switch (key) {
    case 'ArrowLeft':
      return addDays(day, -1);
    case 'ArrowRight':
      return addDays(day, 1);
    case 'ArrowUp':
      return addDays(day, -7);
    case 'ArrowDown':
      return addDays(day, 7);
    case 'Home':
      return addDays(day, -weekdayIndex(day));
    case 'End':
      return addDays(day, 6 - weekdayIndex(day));
    default:
      return undefined;
  }
}
