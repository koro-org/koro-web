/**
 * Satış ve ödeme anları (WEB-179, R-008 E12). Satış açılışı, satış bitişi ve son ödeme Go'da an olarak tutulur; ekranlar
 * bunları gün + saat olarak, hep Türkiye saatinde gösterir. Sipariş sonucu, sipariş ayrıntısı ve havale talimatı aynı
 * biçimi kullanır, böylece aynı son ödeme anı her yerde aynı okunur. Satışın açılıp açılmadığına Go karar verir (sepete
 * eklemede denetlenir); burası yalnız gösterilecek cümleyi seçer.
 */
export const PURCHASE_TIME_ZONE = 'Europe/Istanbul';

/** `format.dateTime` seçenekleri: "9 Aralık 2026 12:30" (Türkiye saati). */
export const MOMENT_FORMAT = {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: PURCHASE_TIME_ZONE,
} as const;

/**
 * Satış penceresine göre an (`now` sunucunun istek anı, ms): açılıştan önce `before`, bitiş geçtiyse `after`, yoksa
 * `open`. Tanımsız ya da okunamayan uç sınır sayılmaz.
 */
export function salesPhase(
  sales: { sales_start_at?: string; sales_end_at?: string },
  now: number,
): 'before' | 'open' | 'after' {
  const start = sales.sales_start_at ? Date.parse(sales.sales_start_at) : NaN;
  const end = sales.sales_end_at ? Date.parse(sales.sales_end_at) : NaN;
  if (Number.isFinite(start) && start > now) return 'before';
  if (Number.isFinite(end) && end <= now) return 'after';
  return 'open';
}
