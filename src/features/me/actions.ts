import { withdrawMyClubClaim } from '@/lib/api/generated/endpoints/directory/directory';
import {
  followOrg,
  hidePost,
  likePost,
  muteOrg,
  savePost,
  unfollowOrg,
  unhidePost,
  unlikePost,
  unmuteOrg,
  unsavePost,
} from '@/lib/api/generated/endpoints/feed/feed';
import {
  markAllMyNotificationsRead,
  markMyNotificationRead,
} from '@/lib/api/generated/endpoints/notify/notify';
import { leaveMyMembership } from '@/lib/api/generated/endpoints/orgs/orgs';

/**
 * Oturumlu kullanıcının tek tık eylemleri, **serileştirilebilir** tanım olarak: sunucu bileşeni (liste satırı) istemci
 * düğmesine işlev değil bu nesneyi verir; düğme `runMeAction` ile Orval'ın tarayıcı istemcisini (aynı origin, oturum
 * cookie'si tarayıcıda) çağırır. Yeni eylem = birliğe bir üye + aşağıda bir dal (tip denetimi eksik dalı yakalar).
 * Go'daki PUT/DELETE uçları idempotenttir; buradaki POST'larda `Idempotency-Key` isteğe bağlıdır (04 §1.8).
 */
export type MeAction =
  | { kind: 'markNotificationRead'; notificationId: string }
  | { kind: 'markAllNotificationsRead' }
  | { kind: 'follow' | 'unfollow' | 'mute' | 'unmute'; orgId: string }
  /** Takibin bildirimleri (Kulüplerim anahtarı, WEB-111): `followOrg` idempotent PUT, gövde yalnız `notify`. */
  | { kind: 'followNotify'; orgId: string; notify: boolean }
  | { kind: 'save' | 'unsave' | 'like' | 'unlike' | 'hide' | 'unhide'; postId: string }
  | { kind: 'leaveMembership'; membershipId: string }
  | { kind: 'withdrawClubClaim'; claimId: string };

export function runMeAction(action: MeAction): Promise<unknown> {
  switch (action.kind) {
    case 'markNotificationRead':
      return markMyNotificationRead(action.notificationId);
    case 'markAllNotificationsRead':
      return markAllMyNotificationsRead();
    case 'follow':
      return followOrg(action.orgId, {});
    case 'followNotify':
      return followOrg(action.orgId, { notify: action.notify });
    case 'unfollow':
      return unfollowOrg(action.orgId);
    case 'mute':
      return muteOrg(action.orgId);
    case 'unmute':
      return unmuteOrg(action.orgId);
    case 'save':
      return savePost(action.postId);
    case 'unsave':
      return unsavePost(action.postId);
    case 'like':
      return likePost(action.postId);
    case 'unlike':
      return unlikePost(action.postId);
    case 'hide':
      return hidePost(action.postId);
    case 'unhide':
      return unhidePost(action.postId);
    case 'leaveMembership':
      return leaveMyMembership(action.membershipId);
    case 'withdrawClubClaim':
      return withdrawMyClubClaim(action.claimId);
    default: {
      const never: never = action;
      throw new Error(`bilinmeyen eylem: ${JSON.stringify(never)}`);
    }
  }
}
