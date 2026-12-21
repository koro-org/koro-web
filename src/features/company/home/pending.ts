import { pipelineQuery } from '@/features/company/pipeline/model';
import { STATUS_PARAM } from '@/features/org/list';
import { deliveryHref } from '@/features/purchases/delivery';
import type { HomeTodoDTO, RangeDTO } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

import { COMPANY_TODOS } from '../insights/model';

/**
 * Üst çubuktaki bekleyenler (WEB-167; koro-design v1.2 `panel-parcalar.mjs` `bekleyenMenu`, `teslim/panel/NOTLAR.md`
 * "Bekleyenler üst çubukta"). Saf: Go'nun yanıtlarından menünün hâli. Sayı hesaplanmaz.
 *
 * Satırlar: ödeme bekleyen sipariş ve onay bekleyen teslim (`HomeSummary.todos`, tüm tarihler) + teslim bekleyen kalem
 * (`CompanyStats.sponsorship.awaiting_delivery`, özetin dönemi; WEB-163'ün ana sayfa kartındaki bağlantının yeni yeri)
 * + zamanı gelen adımlar (WEB-188, BE-287 `pipeline_due`: açık kayıtların bugün ya da önce düşen sonraki adımları, çağırana
 * atanmış ya da sahipsiz).
 *
 * Go işleri yetki gruplarıyla verir: ticaret işleri (`orders.order.list`) birlikte gelir ya da hiç gelmez; adım
 * kendi kapısıyla (`pipeline.item.list`; işe alım rolü dahil). Bu yüzden:
 * - hiçbir grup yoksa (yetki yok, başka türün özeti) menü çizilmez (`gizli`);
 * - bilinen her sayı 0 ise "Bekleyen işin yok." (`bos`);
 * - bir grubun işi eksik gelirse ya da istatistik okunamadıysa okunan satırlar gösterilir ama "yok" denmez (`eksik`).
 */
const COMMERCE_TODOS = COMPANY_TODOS;
const PIPELINE_TODOS = ['pipeline_due'] as const;
const TODO_GROUPS = [COMMERCE_TODOS, PIPELINE_TODOS] as const;

/** Kulübün işleri (WEB-197), gösterim sırasıyla. Her birinin Go'da kendi kapısı var. */
const CLUB_TODOS = [
  'membership_requests',
  'event_suggestions',
  'orders_to_deliver',
  'payout_account_missing',
] as const;

export const PENDING_KEYS = [
  ...COMMERCE_TODOS,
  'deliveries_pending',
  ...PIPELINE_TODOS,
  ...CLUB_TODOS,
] as const;
export type PendingKey = (typeof PENDING_KEYS)[number];

/** Satıcının yapacağı iş: şirket yalnız bekler (tasarım cevabı E45, WEB-196). Gerisi şirketin kendi işidir. */
export const SELLER_KEYS: readonly PendingKey[] = ['deliveries_pending'];

/** Bekleyenlerin sahibi: şirketin kendi iş türü sayısı ve satıcıdan teslim beklenip beklenmediği. */
export function pendingOwners(rows: readonly PendingRow[]): { own: number; seller: boolean } {
  const seller = rows.filter((row) => SELLER_KEYS.includes(row.key)).length;
  return { own: rows.length - seller, seller: seller > 0 };
}

export type PendingRow = { key: PendingKey; count: number; more: boolean };

/**
 * Teslim bekleyen kalemler: sayı (Go'nun `awaiting_delivery`'si), `hata` (istatistik okunamadı) ya da `undefined`
 * (uygulanmaz: rol/yetki yok ya da alanı vermeyen eski sunucu).
 */
export type DeliveryPending = number | 'hata' | undefined;

export type PendingView =
  | { kind: 'gizli' }
  | { kind: 'bos' }
  | { kind: 'dolu'; rows: PendingRow[]; eksik: boolean }
  | { kind: 'eksik' };

/** Özette ticaret işleri var mı (yoksa teslim bekleyen kalem için istatistik okunmaz). */
export const hasCommerceTodos = (todos: readonly HomeTodoDTO[] | undefined) =>
  COMMERCE_TODOS.some((key) => todos?.some((item) => item.key === key));

export function pendingView(
  todos: readonly HomeTodoDTO[] | undefined,
  delivery?: DeliveryPending,
): PendingView {
  const rowOf = (key: (typeof TODO_GROUPS)[number][number]): PendingRow[] => {
    const todo = todos?.find((item) => item.key === key);
    return todo ? [{ key, count: todo.count, more: todo.more }] : [];
  };
  const groups = TODO_GROUPS.map((group) => group.flatMap(rowOf));
  const [commerce, pipeline] = groups as [PendingRow[], PendingRow[]];
  if (commerce.length + pipeline.length === 0) return { kind: 'gizli' };
  const known = [...commerce];
  if (commerce.length > 0 && typeof delivery === 'number') {
    known.push({ key: 'deliveries_pending', count: delivery, more: false });
  }
  known.push(...pipeline);
  const eksik =
    groups.some((rows, i) => rows.length > 0 && rows.length < TODO_GROUPS[i]!.length) ||
    (commerce.length > 0 && delivery === 'hata');
  const rows = known.filter((row) => row.count > 0);
  if (rows.length > 0) return { kind: 'dolu', rows, eksik };
  return eksik ? { kind: 'eksik' } : { kind: 'bos' };
}

/** Kulübün bekleyenleri: yalnız Go'nun verdiği işler; hiçbiri verilmediyse (yetki yok) menü çizilmez. */
export function clubPendingView(todos: readonly HomeTodoDTO[] | undefined): PendingView {
  const known = CLUB_TODOS.flatMap((key): PendingRow[] => {
    const todo = todos?.find((item) => item.key === key);
    return todo ? [{ key, count: todo.count, more: todo.more }] : [];
  });
  if (known.length === 0) return { kind: 'gizli' };
  const rows = known.filter((row) => row.count > 0);
  return rows.length > 0 ? { kind: 'dolu', rows, eksik: false } : { kind: 'bos' };
}

/**
 * Satırların bağlantısı (WEB-163 filtreleri korunur): ödeme bekleyenler Siparişler'in "Ödeme bekleyen" sekmesine; onay
 * bekleyen teslimler tarihsiz teslim listesine (`deliveryHref(…, 'marked')`: bütün açık kalemler, Go'nun `todos`'u da
 * tarihsiz); teslim bekleyenler sayının döneminin listesine (`deliveryHref(…, 'pending', range)`: sayı ile liste
 * eşleşir); zamanı gelen adımlar İzlenenler listesine, "bugün ya da gecikmiş" süzgeci ve sonraki adım sırasıyla (`pipelineDueHref`).
 */
export function pendingHrefs(paths: OrgPanelPaths, range?: RangeDTO): Record<PendingKey, string> {
  return {
    orders_awaiting_payment: `${paths.company.orders}?${STATUS_PARAM}=awaiting_payment`,
    deliveries_to_confirm: deliveryHref(paths.company.orders, 'marked'),
    deliveries_pending: deliveryHref(paths.company.orders, 'pending', range),
    pipeline_due: pipelineDueHref(paths),
    membership_requests: `${paths.members}?${STATUS_PARAM}=pending`,
    event_suggestions: paths.importedEvents,
    orders_to_deliver: paths.sales,
    payout_account_missing: paths.payments,
  };
}

/**
 * Bugünün adımları (bekleyenler satırı ve sabah bildirimi): İzlenenler listesi, `adim=bugun` (bugün ya da gecikmiş),
 * sonraki adım sırasıyla. Sorumlu süzgeci yok: Go'nun sayısı "benim ya da sahipsiz"dir, listenin süzgeci ikisinden
 * birini seçer; ikisini birden gösteren liste herkesinkini de gösterir (sayı ≤ satır).
 */
export function pipelineDueHref(paths: OrgPanelPaths): string {
  const query = pipelineQuery({ view: 'liste', filters: { due: 'bugun', sort: 'sonraki-adim' } });
  return `${paths.company.pipeline}?${new URLSearchParams(query)}`;
}
