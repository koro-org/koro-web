import { AdminListReportsReason } from '@/lib/api/generated/model';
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
