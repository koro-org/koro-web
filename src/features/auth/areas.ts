import { MANAGER_ROLES } from '@/features/org/roles';
import type { MeDTO } from '@/lib/api/generated/model';
import {
  ADMIN_PATH,
  DASHBOARD_PATH,
  isPanelKind,
  ORG_PANEL_PATHS,
  type PanelKind,
} from '@/lib/routes';

/**
 * Üst çubuktaki alan değiştiricinin bağlantıları (WEB-048; rol/kurum değiştirici): kişisel alan, yönetim rolü taşıdığın
 * org türlerinin panelleri (kurum seçimi o panelin seçicisinde, `OrgPicker`) ve platform rolün varsa yönetim. Yalnız
 * menü **ipucudur** (`getMe.memberships`/`platform_roles`); yetkiyi her sayfada Go denetler. Tek alan kalırsa boş
 * döner (değiştirecek bir şey yok).
 */
export type AreaKey = 'personal' | PanelKind | 'admin';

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
  const links: { key: AreaKey; href: string }[] = [
    { key: 'personal', href: DASHBOARD_PATH },
    ...(['club', 'company', 'university'] as const)
      .filter((kind) => kinds.has(kind))
      .map((kind) => ({ key: kind, href: ORG_PANEL_PATHS[kind] })),
    ...(me.platform_roles.length > 0 ? [{ key: 'admin' as const, href: ADMIN_PATH }] : []),
  ];
  return links.length > 1 ? links : [];
}
