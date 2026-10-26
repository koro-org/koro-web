/**
 * Şirket panelinin düğme **ipuçları** (WEB-013; saf, birim testli). Yetki kararı değildir: her uç Go'da `authz.Can`
 * ile denetlenir (03 §5.10–5.18). Şirkette `recruiter` (cmm) okur ve keşif/iletişim yapar; satın alma, fatura bilgisi,
 * sipariş iptali, teslim onayı/itirazı yalnız `company_admin` ve `company_owner`'ın (cma). Rol bilinmiyorsa (platform
 * personeli, üye olmayan) düğme gösterilir ve karar Go'nundur (`showsManagement` ile aynı ilke).
 */
export const COMPANY_ADMIN_ROLES = ['company_owner', 'company_admin'] as const;

export function companyAdminHint(role: string | undefined): boolean {
  return role === undefined || (COMPANY_ADMIN_ROLES as readonly string[]).includes(role);
}
