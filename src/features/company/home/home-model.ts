import type { CompanyStats, HomeMetricDTO, SponsoredEventDTO } from '@/lib/api/generated/model';

import { type CompanyMetricKey, countOf } from '../insights/model';

/**
 * Şirket ana sayfasının saf yardımcıları (WEB-168; koro-design v1.2 `sayfalar/panel/genel-bakis.mjs`). Yalnız
 * sözleşmedeki alanlar: sayılar Go'nun, burada seçilir ve yerleştirilir. İki istisna prototiple aynıdır ve yalnız
 * kesin ya da Go'nun yayımladığı tahminlerden yapılır: yanıtlanan talep sayısı (kabul + ret + süresi dolan, Go'nun
 * `acceptance_rate` tanımı) ve giriş/kayıt yüzdesi (ikisi de eşik üstündeyse).
 */

/** Bir sayının altındaki bağlam cümlesi: metin anahtarı + değerleri (`company.home.context.<id>`). */
export type MetricContext =
  | { id: 'posts'; values: { count: number } }
  | { id: 'postsNone'; values?: undefined }
  | { id: 'rights'; values: { total: number; remaining: number } }
  | { id: 'rightsLeft'; values: { remaining: number } }
  | { id: 'rate'; values: { answered: number; accepted: number } }
  | { id: 'rateNone'; values?: undefined }
  | { id: 'ordersAwaiting'; values: { count: number } }
  | { id: 'ordersNoneAwaiting'; values?: undefined };

/**
 * Bağlam cümlesi (prototip `baglam`): ölçünün dönemiyle aynı dönemde okunmuş `getCompanyStats`'tan. Sayı 0 ya da
 * yoksa (duyuru, sipariş) cümle yok; istatistik yoksa yalnız oransız oranın cümlesi.
 */
export function metricContext(
  metric: HomeMetricDTO & { key: CompanyMetricKey },
  stats: CompanyStats | null | undefined,
): MetricContext | null {
  if (metric.key === 'contact_acceptance_rate' && metric.value === null) return { id: 'rateNone' };
  if (!stats) return null;
  switch (metric.key) {
    case 'posts_published':
      if (!metric.value) return null;
      return stats.posts.targeted > 0
        ? { id: 'posts', values: { count: stats.posts.targeted } }
        : { id: 'postsNone' };
    case 'contact_requests_sent': {
      const right = stats.package.find((p) => p.feature === 'contact_request');
      if (!right) return null;
      return right.total > 0
        ? { id: 'rights', values: { total: right.total, remaining: right.remaining } }
        : { id: 'rightsLeft', values: { remaining: right.remaining } };
    }
    case 'contact_acceptance_rate': {
      const by = stats.contact_requests.by_status;
      const accepted = countOf(by, 'accepted');
      const answered = accepted + countOf(by, 'declined') + countOf(by, 'expired');
      return answered > 0 ? { id: 'rate', values: { answered, accepted } } : null;
    }
    case 'orders_placed': {
      if (!metric.value) return null;
      const awaiting = countOf(stats.sponsorship.by_status, 'awaiting_payment');
      return awaiting > 0
        ? { id: 'ordersAwaiting', values: { count: awaiting } }
        : { id: 'ordersNoneAwaiting' };
    }
  }
}

/** Giriş grafiğinin satırı: kayıt eşik üstünde (Go'nun tahmini); giriş eşik altındaysa `null` ("10’dan az"). */
export type EntryRow = {
  id: string;
  title: string;
  registered: number;
  checkedIn: number | null;
};

export type EntryChart = {
  rows: EntryRow[];
  /** Ortak ölçek: en büyük kayıt. */
  max: number;
  /** Girişlerin toplamı; bir giriş eşik altındaysa `null` (toplam yazılmaz). */
  total: number | null;
  /** Yapılmış ama katılımı gösterilemeyen etkinlikler (hassas kategori, okunamayan, eşik altı kayıt). */
  hidden: number;
};

/**
 * "Etkinliklere giriş" (prototip `girisGrafigi`): katılımı olan ve kaydı eşik üstündeki her etkinlik. Go `events`'i
 * yalnız dönemin siparişlerinin etkinlikleriyle verir (en çok 50); başka etkinlik uydurulmaz.
 */
export function entryChart(events: readonly SponsoredEventDTO[]): EntryChart {
  const rows: EntryRow[] = [];
  let hidden = 0;
  for (const event of events) {
    const registered = event.participation?.registered;
    if (!registered || registered.below_threshold || registered.count === null) {
      if (event.held) hidden += 1;
      continue;
    }
    const checked = event.participation!.checked_in;
    rows.push({
      id: event.event_id,
      title: event.title,
      registered: registered.count,
      checkedIn: checked.below_threshold || checked.count === null ? null : checked.count,
    });
  }
  const max = Math.max(0, ...rows.map((row) => row.registered));
  const total = rows.every((row) => row.checkedIn !== null)
    ? rows.reduce((sum, row) => sum + (row.checkedIn ?? 0), 0)
    : null;
  return { rows, max, total, hidden };
}

/** Giriş yüzdesi (0–1); giriş eşik altındaysa yok. */
export function entryRate(row: EntryRow): number | null {
  return row.checkedIn === null || row.registered <= 0 ? null : row.checkedIn / row.registered;
}

/**
 * "Sıradaki" (prototip `sirada`): henüz yapılmamış, yayımda ve tarihi bilinen etkinliklerden en erken başlayanı.
 * Yalnız dönemin siparişlerinin etkinlikleri arasından (Go `events`): daha önce sipariş edilen etkinlik görünmez.
 */
export function nextSponsoredEvent(
  events: readonly SponsoredEventDTO[],
): (SponsoredEventDTO & { starts_at: string }) | undefined {
  return events
    .filter(
      (event): event is SponsoredEventDTO & { starts_at: string } =>
        !event.held &&
        event.status === 'published' &&
        Boolean(event.starts_at) &&
        Boolean(event.title),
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
}
