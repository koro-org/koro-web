import type { PostManageDTO } from '@/lib/api/generated/model';
import { ListOrgPostsManageStatusItem } from '@/lib/api/generated/model';

/**
 * Gönderi durumuna göre gösterilecek eylemler (saf; birim testli). Yalnız düğme ipucudur: geçişin geçerliliğine Go
 * karar verir (409 `feed.invalid_state`). Sözleşmeye göre: `updatePost` taslak/incelemede/yayımlanmış gönderiyi
 * düzenler; `publishPost` taslağı yayımlar; `deletePost` hiç yayımlanmamışı siler, yayımlanmış/gizlenmişi kaldırır;
 * kaldırılan gönderi yalnız durum olarak görünür; dağıtım yalnız hedefli (`segment`) gönderiye ve gönderi başına bir
 * kez: `dispatch_id` varsa (BE-127) yeni dağıtım yerine dağıtımın sayfasına bağlantı.
 */
export const POST_STATUSES = Object.values(ListOrgPostsManageStatusItem);

export type PostActions = {
  edit: boolean;
  publish: boolean;
  remove?: 'delete' | 'remove';
  dispatch: boolean;
};

export function postActions(
  post: Pick<PostManageDTO, 'status' | 'audience_kind' | 'dispatch_id'>,
): PostActions {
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
    dispatch:
      post.audience_kind === 'segment' && !post.dispatch_id && s !== 'hidden' && s !== 'removed',
  };
}

/** Satır eylemlerinin (istemci bileşeni) gördüğü alanlar: yalnız eylem için gerekenler. */
export type PostRow = Pick<
  PostManageDTO,
  'post_id' | 'status' | 'audience_kind' | 'commercial_flag' | 'title' | 'dispatch_id'
>;

export function toPostRow(post: PostRow): PostRow {
  return {
    post_id: post.post_id,
    status: post.status,
    audience_kind: post.audience_kind,
    commercial_flag: post.commercial_flag,
    title: post.title,
    ...(post.dispatch_id ? { dispatch_id: post.dispatch_id } : {}),
  };
}
