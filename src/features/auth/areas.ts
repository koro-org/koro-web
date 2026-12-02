import { MANAGER_ROLES } from '@/features/org/roles';
import type { MeDTO } from '@/lib/api/generated/model';
import { ADMIN_PATH, isPanelKind, ORG_PANEL_PATHS, type PanelKind } from '@/lib/routes';

/**
 * Hesap menüsündeki panel bağlantıları (WEB-094; eski üst çubuk alan değiştiricisi, WEB-048): yönetim rolü taşıdığın
 * org türlerinin panelleri (kurum seçimi o panelin seçicisinde, `OrgPicker`) ve platform rolün varsa yönetim. Kişisel
 * alana dönüş logo ve menünün kendisidir; ayrı öğe yok. Yalnız menü **ipucudur** (`getMe.memberships`/
 * `platform_roles`); yetkiyi her sayfada Go denetler.
 */
export type AreaKey = PanelKind | 'admin';

export function areaLinks(
  me: Pick<MeDTO, 'memberships' | 'platform_roles'>,
): { key: AreaKey; href: string }[] {
  const kinds = new Set<PanelKind>();
  for (const m of me.memberships) {
    if (
      isPanelKind(m.org_kind) &&
      (MANAGER_ROLES[m.org_kind] as readonly string[]).includes(m.role)
    ) {
      kinds.add(m.org_kind);
    }
  }
  return [
    ...(['club', 'company', 'university'] as const)
      .filter((kind) => kinds.has(kind))
      .map((kind) => ({ key: kind, href: ORG_PANEL_PATHS[kind] })),
    ...(me.platform_roles.length > 0 ? [{ key: 'admin' as const, href: ADMIN_PATH }] : []),
  ];
}
