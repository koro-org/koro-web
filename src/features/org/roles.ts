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

/** Üniversitede rol atama ve davet platforma ait. Üye olan personel yalnız üyelik rolüyle işlem yapar (BE-214). */
export function universityPlatformHint(role: string | undefined, platformAdmin: boolean) {
  return platformAdmin && role === undefined;
}

/**
 * Satıcı ticaretinde yazma ve para ekranları anlamlı mı (ipucu; WEB-031, 03 §5.13–5.18 `uni` sütunu ve k-cs). Satıcı
 * kulübün yöneticisi ve üniversite temsilcisi (`university_rep`) hepsini görür. Kariyer merkezi (`career_staff`) yalnız
 * okur: org'un teklifleri, satılan kalemleri ve sipariş satıcı görünümü, bunlara açılan iade talepleri. Teklif yazma,
 * onaya gönderme ve iptal, teslim işareti, teslim ve talep kanıtı, alacaklı/bakiye/banka hesabı, hakediş, fatura ve yasal
 * taraf onda yok (`orders.line.list_sales`, `catalog.offering.list_org`, `payments.refund_request.list_sales` k-cs'siz;
 * gerisi k-cs). Rol bilinmiyorsa gösterilir ve karar Go'nundur (`showsManagement` ilkesi).
 */
export const SELLER_READ_ONLY_ROLES = ['career_staff'] as const;

export function sellerManagerHint(role: string | undefined): boolean {
  return !(role && (SELLER_READ_ONLY_ROLES as readonly string[]).includes(role));
}

/**
 * Org seçici: bu türdeki etkin üyeliklerden yönetim rolü taşıyanlar (ada, sonra üniversiteye göre sıralı). Kulüpte
 * üniversitenin kısa adı (yoksa adı) ayırıcıdır: iki üniversitenin aynı adlı kulübü seçmeden ayırt edilir (WEB-178,
 * UX R-008 K12/E10). Rol, satırda görev adı olarak gösterilir; erişim kararı değildir.
 */
export function managedOrgs(memberships: readonly MyMembershipDTO[], kind: PanelKind) {
  return memberships
    .filter((m) => m.status === 'active' && m.org.kind === kind)
    .filter((m) => (MANAGER_ROLES[kind] as readonly string[]).includes(m.role))
    .map((m) => {
      const university = m.org.university?.short_name || m.org.university?.name;
      return {
        orgId: m.org.org_id,
        name: m.org.name,
        role: m.role,
        ...(university ? { university } : {}),
      };
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'tr') ||
        (a.university ?? '').localeCompare(b.university ?? '', 'tr'),
    );
}

/**
 * Seçici sayfasında tek kurum: kullanıcı doğrudan o kurumun paneline gider (07 §3.3). Liste ilk sayfaya sığmadıysa
 * (`more`) seçici kalır.
 */
export function soleOrg<T>(items: readonly T[], more: boolean): T | undefined {
  return items.length === 1 && !more ? items[0] : undefined;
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

/**
 * Üye satırında hangi eylemler anlamlı (ipucu; 03 §5.2 `orgs.member.change_role` / `orgs.member.remove`, k5, k6):
 * - Üye kartı (`getMemberCard`) yalnız kulüpte; şirket ve üniversitede Go 404 döner.
 * - Rol değişikliği: kulüpte `club_admin`, şirkette `company_owner`/`company_admin`, üniversitede yalnız platform
 *   yöneticisi (k5). Şirket sahibinin rolü bu listeden değişmez (yalnız sahiplik devri; k5) ve çıkarılamaz (tek sahip; k6).
 * - Çıkarma: kulüpte `club_admin`, üniversitede `university_rep` (`career_staff` değil; k-cs), şirkette sahip/yönetici;
 *   platform yöneticisi hepsinde.
 * - Rol bilinmiyorsa (üye değil; ör. platform personeli) her şey gösterilir ve karar Go'nundur (`showsManagement` gibi).
 */
const ROLE_CHANGERS = {
  club: ['club_admin'],
  university: [],
  company: ['company_owner', 'company_admin'],
} as const satisfies Record<PanelKind, readonly string[]>;

const MEMBER_REMOVERS = {
  club: ['club_admin'],
  university: ['university_rep'],
  company: ['company_owner', 'company_admin'],
} as const satisfies Record<PanelKind, readonly string[]>;

/** Oturumdaki kullanıcı (`OrgContext.role` / `platformAdmin` ipuçları). */
export type MemberActor = { role?: string; platformAdmin: boolean; userId?: string };

export type MemberActions = { card: boolean; roles: readonly AssignableRole[]; remove: boolean };

export function memberActions(
  kind: PanelKind,
  actor: MemberActor,
  memberRole: string,
): MemberActions {
  const may = (table: Record<PanelKind, readonly string[]>) =>
    actor.role === undefined ||
    (kind !== 'university' && actor.platformAdmin) ||
    table[kind].includes(actor.role);
  const owner = kind === 'company' && memberRole === 'company_owner';
  return {
    card: kind === 'club',
    roles:
      owner || !may(ROLE_CHANGERS)
        ? []
        : ASSIGNABLE_ROLES[kind].filter((role) => role !== memberRole),
    remove: !owner && may(MEMBER_REMOVERS),
  };
}
