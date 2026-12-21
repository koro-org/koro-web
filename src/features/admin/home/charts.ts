import { cubukDegeri, type Sayi, tamSayi } from '@/components/koro/grafik/sayi';
import { NORTH_STAR } from '@/features/stats/format';
import type { MetricDTO, PlatformStats } from '@/lib/api/generated/model';

/**
 * Genel bakıştaki "Öğrenciler" ve "Kulüpler" grafiklerinin kararları (WEB-198; saf, birim testli). Sayılar Go'nun:
 * `adminGetProductMetrics` (doğrulanmış, aktif, etkileşimde bulunan öğrenci; kulüpler) ve `getAdminStats` (öğrenci
 * olarak kaydolan hesap, yaklaşan etkinlik).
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
