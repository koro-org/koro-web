import {
  AdminListReportsReason,
  type ReportedOrgDTO,
  type ReportedOrgSnapshotDTO,
  type ReportedPostDTO,
  type ReportedSnapshotDTO,
} from '@/lib/api/generated/model';
import { AdminModeratePostBody } from '@/lib/api/generated/zod/feed/feed.zod';

/**
 * Moderasyonun gösterim kuralları (03 §5.7, 04 §2.7 / F.4; WEB-015; saf, birim testli).
 *
 * - **Gerekçe kodu** (`reason_code`, `^[a-z_]{2,40}$`) yazar org'a gösterilir. Go serbest kod kabul eder; tutarlı kalsın
 *   ve org paneli çevirebilsin diye seçenekler sözleşmedeki şikâyet nedenleridir (`AdminListReportsReason`: spam,
 *   taciz, nefret, cinsel içerik, yanıltıcı iş ilanı, telif, gizlilik, diğer). Kullanıcı kararı (ticket): ayrı katalog.
 * - **Gönderi eylemleri** gönderinin durumuna göre (Go geçiş tablosu `adminModeratePost`): onay bekleyen → onayla/kaldır,
 *   yayında → gizle/kaldır, gizli → geri yükle/kaldır, kaldırılmış → geri yükle (itiraz; yalnız moderatörün kaldırdığı).
 *   Tabloya uymayan eylem Go'da 409 `feed.invalid_state`.
 */
export const MODERATION_REASON_CODES = Object.values(AdminListReportsReason);

export type PostModerationAction = (typeof AdminModeratePostBody.shape.action.options)[number];

const BY_STATUS: Record<string, readonly PostModerationAction[]> = {
  pending_review: ['approve', 'remove'],
  published: ['hide', 'remove'],
  hidden: ['restore', 'remove'],
  removed: ['restore'],
};

export function postModerationActions(status: string): readonly PostModerationAction[] {
  return BY_STATUS[status] ?? [];
}

/** Boş alan ile olmayan alan aynıdır. */
const differs = (a: string | undefined, b: string | undefined) => (a ?? '') !== (b ?? '');

const changedFields = <F extends string>(differing: Record<F, boolean>): ReadonlySet<F> =>
  new Set((Object.keys(differing) as F[]).filter((field) => differing[field]));

export type OrgProfileField = 'name' | 'description' | 'website_url' | 'social_links' | 'logo';

const sortedLinks = (links: Readonly<Record<string, string>> | undefined) =>
  JSON.stringify(Object.entries(links ?? {}).sort(([a], [b]) => a.localeCompare(b)));

/**
 * Kuruluş şikâyetinde kopya ile güncel profil arasında değişen alanlar (BE-180). Boş alan ile olmayan alan aynıdır;
 * logo adresi her okumada değiştiği için dosya kimliği karşılaştırılır.
 */
export function changedOrgProfileFields(
  snapshot: ReportedOrgSnapshotDTO,
  current: ReportedOrgDTO,
): ReadonlySet<OrgProfileField> {
  return changedFields<OrgProfileField>({
    name: snapshot.name !== current.name,
    description: differs(snapshot.description, current.description),
    website_url: differs(snapshot.website_url, current.website_url),
    social_links: sortedLinks(snapshot.social_links) !== sortedLinks(current.social_links),
    logo: differs(snapshot.logo_file_id, current.logo_file_id),
  });
}

export type PostContentField =
  | 'title'
  | 'body_text'
  | 'event_id'
  | 'type'
  | 'apply_via'
  | 'external_url'
  | 'deadline'
  | 'city'
  | 'work_mode'
  | 'eligible_years';

const sortedYears = (years: readonly number[] | undefined) =>
  [...(years ?? [])].sort((a, b) => a - b).join();

/**
 * Gönderi şikâyetinde kopya ile güncel gönderi arasında değişen alanlar (BE-160). Fırsat alan alan karşılaştırılır:
 * yanıltıcı ilan şikâyetinde asıl değişen çoğu kez dış bağlantı ya da son tarihtir.
 */
export function changedPostContentFields(
  snapshot: ReportedSnapshotDTO,
  current: ReportedPostDTO,
): ReadonlySet<PostContentField> {
  const was = snapshot.opportunity;
  const now = current.opportunity;
  return changedFields<PostContentField>({
    title: differs(snapshot.title, current.title),
    body_text: differs(snapshot.body_text, current.body_text),
    event_id: differs(snapshot.event_id, current.event_id),
    type: differs(was?.type, now?.type),
    apply_via: differs(was?.apply_via, now?.apply_via),
    external_url: differs(was?.external_url, now?.external_url),
    deadline: differs(was?.deadline, now?.deadline),
    city: differs(was?.city, now?.city),
    work_mode: differs(was?.work_mode, now?.work_mode),
    eligible_years: sortedYears(was?.eligible_years) !== sortedYears(now?.eligible_years),
  });
}

/** Gönderi şikâyetten sonra düzenlendi mi? Görsel değişikliği de sayılır; yalnız alan rozetine bakılamaz. */
export function editedAfterSnapshot(
  post: Pick<ReportedPostDTO, 'edited_at'>,
  snapshot: Pick<ReportedSnapshotDTO, 'taken_at'>,
): boolean {
  return Boolean(post.edited_at) && Date.parse(post.edited_at!) > Date.parse(snapshot.taken_at);
}
