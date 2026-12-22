import { cubukDegeri, type Sayi, tamSayi } from '@/components/koro/grafik/sayi';
import { NORTH_STAR } from '@/features/stats/format';
import { dayNumber, dayString } from '@/features/audit/filters';
import type { MetricDTO, PlatformStats, WeeklyCountDTO } from '@/lib/api/generated/model';

/**
 * Genel bakıştaki "Öğrenciler" ve "Kulüpler" grafiklerinin kararları (WEB-198; saf, birim testli). Sayılar Go'nun:
 * `adminGetProductMetrics` (doğrulanmış, aktif, etkileşimde bulunan öğrenci; kulüpler) ve `getAdminStats` (öğrenci
 * olarak kaydolan hesap, son 30 günde etkinlik yapan kulüp, yaklaşan etkinlik).
 *
 * - **10'un altı gizli.** Ürün ölçümünde Go gizler (`suppressed`). `getAdminStats` tam sayı verir, bu yüzden 1–9 hesap
 *   burada gizlenir. Gizli satır `esikAlti` olur: çubuğu sabit boyludur, cümle hiç kurulmaz.
 * - **Çelişen sayı yok.** Kaydolurken "öğrenci" seçmeyen biri de öğrenciliğini doğrulayabilir (ör. kulüp yöneticisi).
 *   Bu yüzden satırlar iç içe küme değildir, araya oran yazılmaz. Doğrulanmış öğrenci kaydolandan çoksa kaydolan
 *   satırı çizilmez. `getAdminStats`'ın `verified_students`, kayıt ve giriş sayıları başka tanımla sayılır, okunmaz.
 */

/** Kişi sayısı bunun altındaysa yazılmaz (Go'nun ürün ölçümündeki k ≥ 10 kuralı). */
export const MIN_PEOPLE = 10;

export type StudentRowKey = 'accounts' | 'verified' | 'active' | 'engaged';
export type StudentChart = {
  /** Hiç öğrenci yok: grafik yerine boş hâl. */
  empty: boolean;
  rows: { key: StudentRowKey; count: Sayi }[];
  /** İçgörü cümlesinin sayıları; biri gizliyse ya da yoksa `null` (cümle yazılmaz). */
  summary: { accounts: number | null; verified: number; active: number } | null;
};

const byCode = (metrics: readonly MetricDTO[], code: string) =>
  metrics.find((m) => m.metric === code);

/** Ölçümün bir terimi: gizliyse "10’dan az", Go vermediyse yok. */
function operand(value: number | null, suppressed: boolean): Sayi | null {
  if (value !== null) return tamSayi(value);
  return suppressed ? { tur: 'esikAlti' } : null;
}

/**
 * `current` ekrandaki dört sayıyla aynı yanıttan gelir (aynı ad, aynı sayı). `period30` her zaman son 30 günün dönem
 * ölçümleridir; üstteki dönem seçimi buraya girmez.
 */
export function studentChart(
  current: readonly MetricDTO[],
  period30: readonly MetricDTO[],
  stats: Pick<PlatformStats, 'users'> | null,
): StudentChart {
  const students = byCode(current, 'verified_active_students');
  const engagedMetric = byCode(period30, NORTH_STAR);
  const verified = students ? operand(students.denominator, students.suppressed) : null;
  // Payda gizliyken Go payı 0 verebilir; üstteki kutu o durumda "10’dan az" der, burada da öyle.
  const active: Sayi | null = students?.suppressed
    ? { tur: 'esikAlti' }
    : operand(students?.numerator ?? null, false);
  const engaged = engagedMetric ? operand(engagedMetric.numerator, engagedMetric.suppressed) : null;
  // Go sıfır olan rolü listeye koymaz.
  const signedUp = stats
    ? (stats.users.by_persona.find((p) => p.key === 'student')?.count ?? 0)
    : null;
  const verifiedCount = verified ? cubukDegeri(verified) : undefined;
  const activeCount = active ? cubukDegeri(active) : undefined;
  const accounts: Sayi | null =
    signedUp === null || (verifiedCount !== undefined && signedUp < verifiedCount)
      ? null
      : signedUp > 0 && signedUp < MIN_PEOPLE
        ? { tur: 'esikAlti' }
        : tamSayi(signedUp);
  const rows = (
    [
      ['accounts', accounts],
      ['verified', verified],
      ['active', active],
      ['engaged', engaged],
    ] as const
  ).flatMap(([key, count]) => (count ? [{ key, count }] : []));
  return {
    empty: rows.every(({ count }) => cubukDegeri(count) === 0),
    rows,
    summary:
      verifiedCount === undefined || activeCount === undefined || accounts?.tur === 'esikAlti'
        ? null
        : {
            accounts: accounts ? cubukDegeri(accounts)! : null,
            verified: verifiedCount,
            active: activeCount,
          },
  };
}

/** Kulüpler: etkin kulüp ve yönetimi onaylanmış olanlar (kurum sayısı, gizlenmez). Ölçüm yoksa `null`. */
export function clubChart(
  current: readonly MetricDTO[],
): { total: number; approved: number } | null {
  const clubs = byCode(current, 'verified_clubs');
  if (!clubs || clubs.numerator === null || clubs.denominator === null) return null;
  return { total: clubs.denominator, approved: clubs.numerator };
}

/** Cümlede "tamamı", "hiçbiri" ya da "N tanesi". */
export function shareOf(part: number, whole: number): 'all' | 'none' | 'some' {
  if (part === 0) return 'none';
  return part === whole ? 'all' : 'some';
}

// --- Aktif öğrencinin 12 haftası (BE-293 `active_students_weekly`) ---

export const CHART_WEEKS = 12;
/** Bundan az haftalık ölçüm varsa çizgi çizilmez. */
export const MIN_WEEKS = 4;

/** `none`: o hafta ölçüm yok (0 değil); `hidden`: 10'dan az kişi, Go sayıyı vermez. */
export type WeekPoint = { weekStart: string } & (
  { kind: 'count'; count: number } | { kind: 'hidden' } | { kind: 'none' }
);

export type WeeklyChart = {
  /** Bu hafta dahil 12 hafta, eskiden yeniye. */
  weeks: WeekPoint[];
  /** Bu haftanın sayısı; ölçülmediyse ya da gizliyse `null` (cümle yazılmaz). */
  now: number | null;
  /** Karşılaştırılan ilk sayı ve kaç hafta önce olduğu; bu hafta dışında sayı yoksa `null`. */
  first: { count: number; weeksAgo: number } | null;
};

/**
 * Haftalık son gece ölçümleri takvime yerleştirilir: listede olmayan hafta `none` olur, sıfır yazılmaz. 4'ten az ölçüm
 * ya da çizgi kuracak iki sayı yoksa `null`.
 */
export function weeklyChart(
  weekly: readonly WeeklyCountDTO[] | undefined,
  today: string,
): WeeklyChart | null {
  if (!weekly || weekly.length < MIN_WEEKS) return null;
  const day = dayNumber(today)!;
  // 1 Ocak 1970 perşembeydi: pazartesiye göre kalan gün.
  const monday = day - ((day + 3) % 7);
  const weeks = Array.from({ length: CHART_WEEKS }, (_, i): WeekPoint => {
    const weekStart = dayString(monday - (CHART_WEEKS - 1 - i) * 7);
    const point = weekly.find((week) => week.week_start === weekStart);
    if (!point) return { weekStart, kind: 'none' };
    return point.suppressed || point.count === null
      ? { weekStart, kind: 'hidden' }
      : { weekStart, kind: 'count', count: point.count };
  });
  const counted = weeks.flatMap((week, i) =>
    week.kind === 'count' ? [{ count: week.count, weeksAgo: CHART_WEEKS - 1 - i }] : [],
  );
  if (counted.length < 2) return null;
  const last = counted.at(-1)!;
  return {
    weeks,
    now: last.weeksAgo === 0 ? last.count : null,
    first: last.weeksAgo === 0 ? counted[0]! : null,
  };
}

/** Ardışık ölçümler tek çizgi olur; ölçülmeyen ve gizli haftada çizgi kesilir. */
export function weekSegments(weeks: readonly WeekPoint[]): { x: number; y: number }[][] {
  const segments: { x: number; y: number }[][] = [];
  weeks.forEach((week, x) => {
    if (week.kind !== 'count') return;
    if (x === 0 || weeks[x - 1]!.kind !== 'count') segments.push([]);
    segments.at(-1)!.push({ x, y: week.count });
  });
  return segments;
}
