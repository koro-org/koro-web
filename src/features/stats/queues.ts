import { STATUS_PARAM, TAX_ID_REVIEW_PARAM } from '@/features/org/list';
import type { OldestWaitingDTO, QueueStats } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Yönetim ana sayfasının kuyruk kartı (BE-196 `getAdminQueues`, WEB-086; saf, birim testli). Go her platform rolüne
 * yalnız işleyebildiği kuyruğu sayar: `null` → satır yok (o kuyruğu işleyemezsin), `0` gösterilir; hepsi `null`
 * (finans, talent) → kart yok. Satır sırası ve hedefleri BE-196 "Web notu"ndan; yetki her listede yine Go'da.
 */
export const QUEUE_REFRESH_MS = 60_000;

export type QueueKey =
  | 'orgReviews'
  | 'taxIdReviews'
  | 'clubClaims'
  | 'contentReports'
  | 'kvkkRequests'
  | 'kvkkRequestsSecondApproval'
  | 'studentDocuments';

export type QueueHref = string | { pathname: string; query: Record<string, string> };

export type QueueRow = {
  key: QueueKey;
  value: number;
  href: QueueHref;
  /** Kuyruktaki en eski işin zamanı (BE-293 `oldest_waiting_at`); boşsa ya da Go vermediyse `null`. */
  oldest: string | null;
};

/** Ana sayfa ve yönetim aramasında aynı süzgeçle açılan listeler. */
export const ORG_REVIEWS = {
  pathname: ADMIN_PATHS.orgs,
  query: { [STATUS_PARAM]: 'pending_review' },
};
export const PENDING_CLAIMS = {
  pathname: ADMIN_PATHS.clubClaims,
  query: { [STATUS_PARAM]: 'pending' },
};

export function queueRows(q: QueueStats, kvkkSecondApprovalOnly: boolean): QueueRow[] {
  // Alanı vermeyen eski sunucuda cümle yazılmaz.
  const oldest = (field: keyof OldestWaitingDTO) =>
    (q as Partial<QueueStats>).oldest_waiting_at?.[field] ?? null;
  const rows: (Omit<QueueRow, 'value'> & { value: number | null })[] = [
    {
      key: 'orgReviews',
      value: q.org_reviews,
      href: ORG_REVIEWS,
      oldest: oldest('org_reviews'),
    },
    // Vergi kimliği kararı bekleyen şirketler (BE-206; WEB-091): kuruluş listesinin süzgeçli kuyruğu.
    {
      key: 'taxIdReviews',
      value: q.tax_id_reviews,
      href: { pathname: ADMIN_PATHS.orgs, query: { [TAX_ID_REVIEW_PARAM]: '1' } },
      oldest: oldest('tax_id_reviews'),
    },
    {
      key: 'clubClaims',
      value: q.club_claims,
      href: PENDING_CLAIMS,
      oldest: oldest('club_claims'),
    },
    {
      key: 'contentReports',
      value: q.content_reports,
      href: ADMIN_PATHS.reports,
      oldest: oldest('content_reports'),
    },
    // Go dpo olmayan platform yöneticisine yalnız ikinci onay bekleyenleri sayar (BE-192, 03 k32); etiket bunu söyler.
    {
      key: kvkkSecondApprovalOnly ? 'kvkkRequestsSecondApproval' : 'kvkkRequests',
      value: q.kvkk_requests,
      href: ADMIN_PATHS.dataRequests,
      oldest: oldest('kvkk_requests'),
    },
    {
      key: 'studentDocuments',
      value: q.student_documents,
      href: ADMIN_PATHS.eduVerifications,
      oldest: oldest('student_documents'),
    },
  ];
  return rows.filter((row): row is QueueRow => row.value !== null);
}

/** Kart çizilir mi: en az bir kuyruk sayılmış (Go `null` olmayan değer vermiş). */
export function hasQueues(q: QueueStats): boolean {
  return queueRows(q, false).length > 0;
}
