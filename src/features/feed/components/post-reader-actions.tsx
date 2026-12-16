import type { ViewerDTO } from '@/lib/api/generated/model';

import { PostActionsBar, type PostHideMode } from './post-actions-bar';

export type { PostHideMode };

/**
 * Oturumlu okurun gönderi eylemleri (WEB-005 + WEB-035; görünüm WEB-111 `PostActionsBar`): beğen, kaydet, gizle,
 * şikâyet et. Çağıran yalnız oturumlu okurda çizer (`viewer` = Go'nun oturumlu okur alanı; ipucu, gerçek denetim
 * Go'da). `viewer` bilinmiyorsa beğen/kaydet açma eylemiyle başlar (uçlar idempotent). `hide`: `refresh` akışta kartı
 * düşürür, `status` gönderi sayfasında yerinde duyurur, `undo` gizlenenler listesinde geri alır (WEB-038); verilmezse
 * gizle yok (kaydedilenler). `likeCount` verilirse beğen düğmesinde sayı.
 */
export function PostReaderActions({
  postId,
  viewer,
  hide,
  likeCount,
}: {
  postId: string;
  viewer?: ViewerDTO;
  hide?: PostHideMode;
  likeCount?: number;
}) {
  return <PostActionsBar postId={postId} viewer={viewer} hide={hide} likeCount={likeCount} />;
}
