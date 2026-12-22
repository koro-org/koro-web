import { KIND_PARAM } from '@/features/admin/list';
import { dayNumber, dayString, FROM_PARAM, todayIn } from '@/features/audit/filters';
import { NORTH_STAR } from '@/features/stats/format';
import { type QueueKey, type QueueRow, queueRows } from '@/features/stats/queues';
import { hasRange, type StatsQuery } from '@/features/stats/range';
import type {
  IngestSummaryDTO,
  MetricDTO,
  ProductMetricsDTO,
  QueueStats,
  RangeDTO,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Yönetim genel bakışının gösterim kararları (WEB-102, 07 §4.7 PA; saf, birim testli). Sayılar Go'nun; burada yalnız
 * hangi işin ve hangi ölçümün görüneceği seçilir. Grafiklerin kararları `charts.ts`'te.
 */

// --- Bekleyen işler (BE-196 `getAdminQueues`; satırlar ve hedefler `queueRows`) ---

/** Bekleyen iş satırı: BE-196 kuyrukları ve toplamanın onay kuyruğu (BE-231 `pending_review`). */
export type PendingBox = Omit<QueueRow, 'key'> & { key: QueueKey | 'ingestQueue' };

/**
 * Bekleyen işler: sıfır olan satır gizlenir. `null`: hiçbir kuyruk sayılmamış. Boş dizi: sayılan kuyrukların
 * hepsi sıfır. İki okuma birbirinden bağımsızdır. Toplanan etkinliklerin onay
 * kuyruğu (`ingestPending`; özet okunamadıysa ya da rol görmüyorsa `null`) en sonda, toplanan etkinlik listesine gider.
 */
export function pendingBoxes(
  queues: QueueStats | null,
  kvkkSecondApprovalOnly: boolean,
  ingestPending: number | null = null,
): PendingBox[] | null {
  const rows: PendingBox[] = queues ? queueRows(queues, kvkkSecondApprovalOnly) : [];
  if (ingestPending !== null) {
    // Özet en eski kaydın zamanını vermez.
    rows.push({
      key: 'ingestQueue',
      value: ingestPending,
      href: ADMIN_PATHS.importedEvents,
      oldest: null,
    });
  }
  if (rows.length === 0) return null;
  return rows.filter((row) => row.value > 0);
}

/** En eski işin kaç gündür beklediği (Istanbul günleri; bugün geldiyse 0). Zaman yoksa ya da okunamıyorsa `null`. */
export function waitingDays(oldest: string | null, today: string): number | null {
  const at = oldest ? new Date(oldest) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  return Math.max(0, dayNumber(today)! - dayNumber(todayIn(at))!);
}

// --- Ölçümler (BE-164 `adminGetProductMetrics`) ---

/** Panodaki dört ölçüm (07 §4.7: satırda en çok 4), kuzey yıldızı başta. Kalanı Metabase'te. */
export const HOME_KPIS = [
  NORTH_STAR,
  'verified_active_students',
  'verified_clubs',
  'event_attendance_rate',
] as const;

export type HomeKpi = (typeof HOME_KPIS)[number];

/** Dönem seçici yalnız Go'nun `period` bölümüne aittir. Eksik ölçümlere sıfır yazılmaz. */
export function homeKpis(metrics: ProductMetricsDTO) {
  const selected = (items: MetricDTO[]) =>
    HOME_KPIS.flatMap((key) => {
      const found = items.find((m) => m.metric === key);
      return found ? [{ ...found, metric: key }] : [];
    });
  return { period: selected(metrics.period), current: selected(metrics.current) };
}

/** Kuruluş listesi, yalnız kulüpler. */
export const CLUBS_HREF = { pathname: ADMIN_PATHS.orgs, query: { [KIND_PARAM]: 'club' } };

/** Listesi olan sayılar o listeye gider. */
export const KPI_HREFS: Partial<Record<HomeKpi, HomeHref>> = {
  verified_active_students: ADMIN_PATHS.users,
  verified_clubs: CLUBS_HREF,
};

/**
 * Sayının altındaki cümle (WEB-198): sayının neyi saydığı ya da kaçın içinden geldiği. Pay ve payda ölçümün kendi
 * yanıtındadır. Cümlenin yazacağı terim gizliyse (`null`) ya da payda sıfırsa cümle yoktur.
 */
export function kpiContext(metric: MetricDTO & { metric: HomeKpi }): {
  id: 'engaged' | 'attendance' | 'active' | 'clubs';
  values: Record<string, number>;
} | null {
  const { numerator, denominator } = metric;
  switch (metric.metric) {
    case NORTH_STAR:
      return { id: 'engaged', values: {} };
    case 'event_attendance_rate':
      return denominator && numerator !== null
        ? { id: 'attendance', values: { registered: denominator, checkedIn: numerator } }
        : null;
    case 'verified_active_students':
      return denominator ? { id: 'active', values: { verified: denominator } } : null;
    case 'verified_clubs':
      return denominator ? { id: 'clubs', values: { total: denominator } } : null;
  }
}

// --- Ölçüm dönemi (yalnız ölçümleri etkiler; kuyruklar anlık) ---

export const RANGE_PRESETS = [7, 30, 90] as const;
/** Go'nun varsayılanı (BE-164): bugün dahil son 30 gün. Bu seçim adressiz sayfadır. */
const DEFAULT_PRESET = 30;

export type HomeHref = string | { pathname: string; query: Record<string, string> };

/** "Son N gün" bağlantısı: başlangıç = bugün − (N − 1), bitiş yok (Go: bugün). Varsayılan seçim adressiz sayfa. */
export function presetHref(days: number, today: string): HomeHref {
  if (days === DEFAULT_PRESET) return ADMIN_PATHS.home;
  return {
    pathname: ADMIN_PATHS.home,
    query: { [FROM_PARAM]: dayString(dayNumber(today)! - (days - 1)) },
  };
}

/** Yanıtın aralığı bir hazır seçime denk mi (bitiş bugün, uzunluk N gün); değilse `null` (özel aralık). */
export function activePreset(range: RangeDTO, today: string): number | null {
  const from = dayNumber(range.from);
  const to = dayNumber(range.to);
  if (from === undefined || to === undefined || range.to !== today) return null;
  const days = to - from + 1;
  return (RANGE_PRESETS as readonly number[]).includes(days) ? days : null;
}

/**
 * Seçili dönem son 30 gün mü (adreste dönem yok ya da aynı aralık elle seçilmiş). Değilse grafikler için son 30 günün
 * ölçümleri ayrıca okunur.
 */
export function isDefaultPeriod(query: StatsQuery, today: string): boolean {
  if (!hasRange(query)) return true;
  return (
    query.from !== undefined &&
    activePreset({ from: query.from, to: query.to ?? today }, today) === DEFAULT_PRESET
  );
}

// --- Bölüm hatası (07 §4.10: "Yüklenemedi." + küçük istek kimliği) ---

const REQUEST_URN = 'urn:koro:request:';

/** RFC 9457 `instance` (`urn:koro:request:<kimlik>`) → istek kimliği; başka biçim yok sayılır. */
export function requestIdOf(instance: string | undefined): string | undefined {
  if (!instance?.startsWith(REQUEST_URN)) return undefined;
  return instance.slice(REQUEST_URN.length) || undefined;
}

// --- Uyarılar (BE-231 `GET /admin/ingest/summary`) ---

/**
 * Panonun uyarı satırı: yalnız eşik aşılınca (07 §4.7: hatalı ya da sessiz toplama kaynağı). Özet kaynak adı taşımaz,
 * satır sayıyı söyler; `href` kaynak listesi. Harcamanın tavana yaklaşması uyarısı yok: web tutar hesaplamaz
 * (`commerce-architecture`), Go özetinde eşik bayrağı yok (yeni BE ticket önerisi, WEB-FAZ-A).
 */
export type HomeAlert = {
  kind: 'failingSources' | 'silentSources';
  count: number;
  href: HomeHref;
};

/** Toplama özetinden uyarılar (saf): Go'nun sağlık sayıları (`sources.failing`, `sources.silent`), sıfır olan yok. */
export function homeAlerts(summary: IngestSummaryDTO): HomeAlert[] {
  const href = ADMIN_PATHS.ingestSources;
  return (
    [
      ['failingSources', summary.sources.failing],
      ['silentSources', summary.sources.silent],
    ] as const
  ).flatMap(([kind, count]) => (count > 0 ? [{ kind, count, href }] : []));
}
