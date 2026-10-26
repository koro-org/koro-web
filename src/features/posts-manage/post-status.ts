import type { PostManageDTO } from '@/lib/api/generated/model';
import { ListOrgPostsManageStatusItem } from '@/lib/api/generated/model';

/**
 * Gönderi durumuna göre gösterilecek eylemler (saf; birim testli). Yalnız düğme ipucudur: geçişin geçerliliğine Go
 * karar verir (409 `feed.invalid_state`). Sözleşmeye göre: `updatePost` taslak/incelemede/yayımlanmış gönderiyi
 * düzenler; `publishPost` taslağı yayımlar; `deletePost` hiç yayımlanmamışı siler, yayımlanmış/gizlenmişi kaldırır;
 * kaldırılan gönderi yalnız listede durum olarak görünür; dağıtım yalnız hedefli (`segment`) gönderiye.
 */
export const POST_STATUSES = Object.values(ListOrgPostsManageStatusItem);

export type PostActions = {
  edit: boolean;
  publish: boolean;
  remove?: 'delete' | 'remove';
  dispatch: boolean;
};

export function postActions(post: Pick<PostManageDTO, 'status' | 'audience_kind'>): PostActions {
  const s = post.status;
  return {
    edit: s === 'draft' || s === 'pending_review' || s === 'published',
    publish: s === 'draft',
    remove:
      s === 'draft' || s === 'pending_review'
        ? 'delete'
        : s === 'published' || s === 'hidden'
          ? 'remove'
          : undefined,
    dispatch: post.audience_kind === 'segment' && s !== 'hidden' && s !== 'removed',
  };
}
