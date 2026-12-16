import type { CompanyStats, HomeMetricDTO, HomeTodoDTO, KeyCount } from '@/lib/api/generated/model';

/**
 * Şirket paneli içgörü kartlarının saf yardımcıları (WEB-113; prototip P2 `panel-parcalar.mjs` `icgoru`). Go'nun
 * `KeyCount` dizileri sırasız ve eksik anahtarlı gelebilir: doğal yaşam döngüsü sırası burada, eksik anahtar 0. Sayı
 * hesaplanmaz; yalnız sıralanır ve seçilir.
 */
export const FULFILLMENT_ORDER = [
  'pending',
  'marked',
  'fulfilled',
  'disputed',
  'cancelled',
] as const;
export const CONTACT_ORDER = ['pending', 'accepted', 'declined', 'expired', 'withdrawn'] as const;
export const DISPATCH_ORDER = ['scheduled', 'running', 'completed', 'cancelled', 'failed'] as const;

/** Şirket yapılacakları (`HomeTodoDTO.key`), gösterim sırasıyla. */
export const COMPANY_TODOS = ['orders_awaiting_payment', 'deliveries_to_confirm'] as const;
export type CompanyTodoKey = (typeof COMPANY_TODOS)[number];

export function countOf(list: readonly KeyCount[], key: string): number {
  return list.find((item) => item.key === key)?.count ?? 0;
}

export function ordered<K extends string>(
  list: readonly KeyCount[],
  order: readonly K[],
): { key: K; count: number }[] {
  return order.map((key) => ({ key, count: countOf(list, key) }));
}

/** Gösterilecek yapılacaklar: şirket anahtarı, sayısı 0'dan büyük (0 = iş yok, satır gizli). */
export function visibleTodos(
  todos: readonly HomeTodoDTO[],
): (HomeTodoDTO & { key: CompanyTodoKey })[] {
  return todos.filter(
    (todo): todo is HomeTodoDTO & { key: CompanyTodoKey } =>
      (COMPANY_TODOS as readonly string[]).includes(todo.key) && todo.count > 0,
  );
}

/** Şirket ölçüleri (`HomeMetricDTO.key`; ana sayfa "Son 30 günde" kartı, koro-design#3 A18). */
export const COMPANY_METRICS = [
  'posts_published',
  'contact_requests_sent',
  'contact_acceptance_rate',
  'orders_placed',
] as const;
export type CompanyMetricKey = (typeof COMPANY_METRICS)[number];

/** Gösterilecek ölçüler: şirket anahtarları, Go'nun verdiği sırayla (başka türün anahtarı atlanır). */
export function visibleMetrics(
  metrics: readonly HomeMetricDTO[] | undefined,
): (HomeMetricDTO & { key: CompanyMetricKey })[] {
  return (metrics ?? []).filter((metric): metric is HomeMetricDTO & { key: CompanyMetricKey } =>
    (COMPANY_METRICS as readonly string[]).includes(metric.key),
  );
}

/** Dönemde hiçbir içgörü yok mu (prototip `bos`): duyuru, gönderim, talep, kitle, sipariş, hak hepsi boş. */
export function hasNoInsights(stats: CompanyStats): boolean {
  return (
    stats.posts.published === 0 &&
    stats.dispatches.count === 0 &&
    stats.contact_requests.sent === 0 &&
    stats.audience.active_segments === 0 &&
    stats.audience.segments.length === 0 &&
    stats.sponsorship.orders === 0 &&
    stats.sponsorship.lines === 0 &&
    stats.sponsorship.events.length === 0 &&
    stats.package.length === 0
  );
}

/** Paket kartının hakkı: hedefli gönderi varsa o (prototip cümlesi), yoksa ilk hak. */
export function headlineFeature(stats: CompanyStats) {
  return stats.package.find((p) => p.feature === 'targeted_post') ?? stats.package[0];
}
