import type { OrgPanelPaths, PanelKind } from '@/lib/routes';

import { showsManagement } from './roles';

/**
 * Org panelinin gezinmesi, org türüne göre (saf; birim testli). Şirket/üniversite panelleri kendi listelerini ekler;
 * listesi olmayan tür yalnız genel bakışı gösterir. Görünürlük `showsManagement` ipucudur (yetki Go'da).
 */
export type OrgNavKey = 'overview' | 'profile' | 'members' | 'invitations' | 'events';

const HREF: Record<OrgNavKey, (paths: OrgPanelPaths) => string> = {
  overview: (p) => p.home,
  profile: (p) => p.profile,
  members: (p) => p.members,
  invitations: (p) => p.invitations,
  events: (p) => p.events,
};

const ORG_NAV: Partial<Record<PanelKind, readonly OrgNavKey[]>> = {
  club: ['overview', 'profile', 'members', 'invitations', 'events'],
};

export function orgNavItems(
  kind: PanelKind,
  role: string | undefined,
  paths: OrgPanelPaths,
): { key: OrgNavKey; href: string }[] {
  const keys = ORG_NAV[kind] ?? ['overview'];
  const management = showsManagement(kind, role);
  return keys
    .filter((key) => key === 'overview' || management)
    .map((key) => ({ key, href: HREF[key](paths) }));
}
