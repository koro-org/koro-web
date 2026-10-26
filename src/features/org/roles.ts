import type { MembershipDTO, MyMembershipDTO } from '@/lib/api/generated/model';
import { ChangeOrgMemberRoleBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import type { PanelKind } from '@/lib/routes';

/**
 * Org panelinde rol **ipuçları** (saf; birim testli). Yetki kararı değildir: her uç Go'da `authz.Can` ile denetlenir,
 * gizlenen düğmenin ucu doğrudan çağrılsa da Go 403/404 döner (sayfa `OrgForbidden` çizer). Buradaki tablolar yalnız
 * "hangi menü/düğme anlamlı" sorusunu yanıtlar (03 §1.2 rol eşlemesi).
 */

/** Panelin yönetim rolleri (org türüne göre; 03 §1.2). */
export const MANAGER_ROLES = {
  club: ['club_admin'],
  university: ['university_rep', 'career_staff'],
  company: ['company_owner', 'company_admin', 'recruiter'],
} as const satisfies Record<PanelKind, readonly string[]>;

/** Rol değişikliği ve davette sunulan roller: sözleşme enum'unun org türüne uyan alt kümesi (Go yine denetler). */
export type AssignableRole = (typeof ChangeOrgMemberRoleBody.shape.role.options)[number];

export const ASSIGNABLE_ROLES = {
  club: ['member', 'club_admin'],
  university: ['university_rep', 'career_staff'],
  company: ['company_admin', 'recruiter'],
} as const satisfies Record<PanelKind, readonly AssignableRole[]>;

/** Oturumdaki kullanıcının bu org'daki rolü (`getMe.memberships`: etkin üyelikler); üye değilse `undefined`. */
export function roleHint(
  memberships: readonly Pick<MembershipDTO, 'org_id' | 'role'>[],
  orgId: string,
): string | undefined {
  return memberships.find((m) => m.org_id === orgId)?.role;
}

/**
 * Yönetim menüsü gösterilsin mi: rol bilinmiyorsa (üye değil; ör. platform personeli ya da yalnız etkinlik görevlisi)
 * her şey gösterilir ve karar Go'nundur; rol biliniyor ve yönetim rolü değilse yönetim öğeleri gizlenir.
 */
export function showsManagement(kind: PanelKind, role: string | undefined): boolean {
  return role === undefined || (MANAGER_ROLES[kind] as readonly string[]).includes(role);
}

/** Org seçici: bu türdeki etkin üyeliklerden yönetim rolü taşıyanlar (ada göre sıralı). */
export function managedOrgs(memberships: readonly MyMembershipDTO[], kind: PanelKind) {
  return memberships
    .filter((m) => m.status === 'active' && m.org.kind === kind)
    .filter((m) => (MANAGER_ROLES[kind] as readonly string[]).includes(m.role))
    .map((m) => ({ orgId: m.org.org_id, name: m.org.name, role: m.role }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

/**
 * Tehlikeli bölgede gösterilecek işlemler (ipucu; 03 §5.2 `orgs.org.close` / `orgs.ownership.transfer`: S·k-own·R ve
 * platform yöneticisi). Şirkette sahip ya da platform yöneticisi devir + kapatma görür; kulüp ve üniversitede devir yok,
 * kapatma yalnız platform yöneticisine.
 */
export function dangerActions(
  kind: PanelKind,
  role: string | undefined,
  platformAdmin: boolean,
): { transfer: boolean; close: boolean } {
  const owner = role === 'company_owner' || platformAdmin;
  return {
    transfer: kind === 'company' && owner,
    close: kind === 'company' ? owner : platformAdmin,
  };
}
