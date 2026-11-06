import {
  AdminListReportsReason,
  type ReportedOrgDTO,
  type ReportedOrgSnapshotDTO,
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
  const differs: Record<OrgProfileField, boolean> = {
    name: snapshot.name !== current.name,
    description: (snapshot.description ?? '') !== (current.description ?? ''),
    website_url: (snapshot.website_url ?? '') !== (current.website_url ?? ''),
    social_links: sortedLinks(snapshot.social_links) !== sortedLinks(current.social_links),
    logo: (snapshot.logo_file_id ?? '') !== (current.logo_file_id ?? ''),
  };
  return new Set((Object.keys(differs) as OrgProfileField[]).filter((field) => differs[field]));
}
