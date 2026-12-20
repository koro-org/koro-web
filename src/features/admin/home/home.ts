import { dayNumber, dayString, FROM_PARAM } from '@/features/audit/filters';
import { NORTH_STAR } from '@/features/stats/format';
import { type QueueHref, type QueueKey, queueRows } from '@/features/stats/queues';
import type {
  AuditEventDTO,
  IngestSummaryDTO,
  MetricDTO,
  ProductMetricsDTO,
  QueueStats,
  RangeDTO,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Yönetim genel bakışının gösterim kararları (WEB-102, 07 §4.7 PA; saf, birim testli). Sayılar Go'nun; burada yalnız
 * hangi işin, hangi ölçümün ve hangi denetim satırının görüneceği seçilir.
 */

// --- Bekleyen işler (BE-196 `getAdminQueues`; satırlar ve hedefler `queueRows`) ---

/** Bekleyen iş satırı: BE-196 kuyrukları ve toplamanın onay kuyruğu (BE-231 `pending_review`). */
export type PendingBox = { key: QueueKey | 'ingestQueue'; value: number; href: QueueHref };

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
    rows.push({ key: 'ingestQueue', value: ingestPending, href: ADMIN_PATHS.importedEvents });
  }
  if (rows.length === 0) return null;
  return rows.filter((row) => row.value > 0);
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

// --- Son işlemler (BE-128 `adminQueryAuditEvents`) ---

export const RECENT_ROWS = 8;
/**
 * Okunan satır sayısı: Go her aramayı denetim kaydına yazar (`audit.event.list`); panonun kendi okumaları listeyi
 * doldurmasın diye bu eylem ayıklanır, kalan ilk 8 satır gösterilir.
 */
export const RECENT_FETCH = 25;
export const AUDIT_SEARCH_ACTION = 'audit.event.list';
/** Okunan dönem (gün): son işlemler için bir hafta yeter; satır yoksa bölüm "kayıt yok" der. */
export const RECENT_DAYS = 7;

export function recentSearch(today: string) {
  return {
    occurred_from: dayString(dayNumber(today)! - (RECENT_DAYS - 1)),
    occurred_to: today,
    limit: RECENT_FETCH,
  };
}

/** İşlem adı yalnız sunucuda çeviri seçmek için kullanılır. Kimlik ve kişi bilgileri özete taşınmaz. */
export type RecentRow = Pick<AuditEventDTO, 'action' | 'outcome' | 'occurred_at'>;

export function recentRows(items: readonly AuditEventDTO[]): RecentRow[] {
  return items
    .filter((e) => e.action !== AUDIT_SEARCH_ACTION)
    .slice(0, RECENT_ROWS)
    .map(({ action, outcome, occurred_at }) => ({ action, outcome, occurred_at }));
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
