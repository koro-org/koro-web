import type {
  adminResetUserMfaResponse,
  adminRevokeUserSessionsResponse,
  adminSuspendUserResponse,
} from '@/lib/api/generated/endpoints/identity/identity';
import type {
  AccountActionDTO,
  AccountActionDTOAction,
  AdminUserDTO,
  PlatformRoleAssignmentDTO,
} from '@/lib/api/generated/model';

import { isPrivilegedRole } from './roles';

/**
 * Dört göz akışlarının **gösterim** kuralları (03 §6.1, 06 H-17/H-47; WEB-015; saf, birim testli). Ayrılık kuralını
 * Go zorlar (`authz.four_eyes_violation`, DB CHECK); burada yalnız hangi düğmenin gösterileceği ve bekleyen adımın kimde
 * olduğu hesaplanır: kendi başlattığın isteği onaylama düğmesi gösterilmez, kendi rolün/hesabın üzerinde işlem
 * düğmesi gösterilmez. Rol bilgisi eksikse (eski satır) Go'nun kararına bırakılır.
 */
export type RoleStep = 'approve' | 'reject' | 'withdraw' | 'revoke' | 'confirmRevoke';

/** Satırda gösterilecek adımlar + kimin beklediği (`waiting`): kendi isteğin/geri alma isteğin ya da kendi rolün. */
export type RoleRowHint = { steps: RoleStep[]; waiting?: 'ownRequest' | 'ownRevoke' | 'self' };

export function roleRowHint(
  a: Pick<
    PlatformRoleAssignmentDTO,
    'status' | 'requested_by' | 'revoke_requested_by' | 'role' | 'user'
  >,
  me: string,
): RoleRowHint {
  if (a.user.user_id === me) {
    return {
      steps: [],
      waiting: a.status === 'pending' || a.status === 'revoke_pending' ? 'self' : undefined,
    };
  }
  switch (a.status) {
    case 'pending':
      // İsteği açan geri çekebilir (geri alma çağrısı bekleyen isteği reddeder); onaylayamaz.
      return a.requested_by === me
        ? { steps: ['withdraw'], waiting: 'ownRequest' }
        : { steps: ['approve', 'reject'] };
    case 'active':
      return { steps: ['revoke'] };
    case 'revoke_pending':
      return a.revoke_requested_by === me
        ? { steps: [], waiting: 'ownRevoke' }
        : { steps: ['confirmRevoke'] };
    default:
      return { steps: [] };
  }
}

/** Verme/geri alma ikinci platform yöneticisini bekler mi (moderatör, destek, DPO hemen yürürlüğe girer). */
export function roleNeedsSecondEye(role: string): boolean {
  return isPrivilegedRole(role);
}

/**
 * Hesap işlemleri (askıya alma, oturumları kapatma, MFA sıfırlama): hedef ayrıcalıklı rol taşıyorsa ilk çağrı 24 saatlik
 * dört göz isteği açar (202), farklı bir platform yöneticisinin aynı çağrısı onaylar (06 H-47). Kendi hesabında işlem
 * yok (Go 403/409).
 */
export function accountActionHint(
  target: { user_id: string; platform_roles: readonly string[] },
  me: string,
): { self: boolean; privileged: boolean } {
  return {
    self: target.user_id === me,
    privileged: target.platform_roles.some(isPrivilegedRole),
  };
}

/**
 * Hesap işlemi yanıtından açılan dört göz isteği: Go 202 döndürürse işlem **yapılmadı**, istek açıldı (askıya almada
 * `AdminUserDTO.pending_action`, oturum kapatma/MFA sıfırlamada gövdenin kendisi `AccountActionDTO`); 200/204 = işlem
 * yapıldı. 202 sözleşmede yanıt şemasıyla (BE-128).
 */
export type AccountActionResponse =
  adminSuspendUserResponse | adminRevokeUserSessionsResponse | adminResetUserMfaResponse;

export function openedRequest(response: AccountActionResponse): AccountActionDTO | undefined {
  if (response.status !== 202) return undefined;
  const data: AccountActionDTO | AdminUserDTO = response.data;
  return 'request_id' in data ? data : data.pending_action;
}

/**
 * Sayfa açılışında hesabın açık dört göz istekleri (`AdminUserDTO.pending_actions`, BE-128; bekleyen ve süresi
 * dolmamış, eskiden yeniye): işlem başına biri. Kendi başlattığın istekte o işlemin düğmesi gösterilmez (`own`); başka
 * bir yöneticinin isteğinde aynı işlemi yapmak onaydır (düğme kalır, Go ayrılığı zorlar).
 */
export type PendingAccountAction = AccountActionDTO & { own: boolean };

export function pendingAccountActions(
  pending: readonly AccountActionDTO[],
  me: string,
): Partial<Record<AccountActionDTOAction, PendingAccountAction>> {
  const out: Partial<Record<AccountActionDTOAction, PendingAccountAction>> = {};
  for (const request of pending) {
    if (request.status !== 'pending') continue;
    out[request.action] = { ...request, own: request.requested_by === me };
  }
  return out;
}

/**
 * Teklif onay kuyruğu (03 §5.14): teklifi oluşturan kişi karar veremez (Go 403 `authz.four_eyes_violation`). Oluşturan
 * yönetim bloğunda (`approval.created_by`, BE-128): oturumdaki kişiyse karar formu gösterilmez. Bilgi yoksa Go karar
 * verir.
 */
export function isOwnOffering(
  offering: { approval?: { created_by?: string } },
  me: string,
): boolean {
  return offering.approval?.created_by === me;
}
