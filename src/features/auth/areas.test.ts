import { describe, expect, it } from 'vitest';

import { ADMIN_PATH, ORG_PANEL_PATHS } from '@/lib/routes';

import { areaLinks } from './areas';

describe('areaLinks (hesap menüsündeki panel bağlantıları)', () => {
  it('yönetim rolü ve platform rolü yoksa panel bağlantısı yok', () => {
    expect(areaLinks({ memberships: [], platform_roles: [] })).toEqual([]);
    // Yönetim rolü olmayan üyelik panel açmaz (A3: panel bağlantıları yalnız yöneticiye).
    expect(
      areaLinks({
        memberships: [
          { org_id: 'o1', org_kind: 'club', role: 'member' },
          { org_id: 'o5', org_kind: 'company', role: 'member' },
          { org_id: 'o6', org_kind: 'university', role: 'member' },
        ],
        platform_roles: [],
      }),
    ).toEqual([]);
  });

  it('tek panel de listelenir (kişisel alan öğesi yok; dönüş logo ve menü)', () => {
    expect(
      areaLinks({
        memberships: [{ org_id: 'o2', org_kind: 'club', role: 'club_admin' }],
        platform_roles: [],
      }),
    ).toEqual([{ key: 'club', href: ORG_PANEL_PATHS.club }]);
  });

  it('yönetim rolü taşınan org türleri sabit sırayla, tür başına bir kez; platform rolü → yönetim', () => {
    expect(
      areaLinks({
        memberships: [
          { org_id: 'o1', org_kind: 'university', role: 'career_staff' },
          { org_id: 'o2', org_kind: 'club', role: 'club_admin' },
          { org_id: 'o3', org_kind: 'club', role: 'club_admin' },
          { org_id: 'o4', org_kind: 'ngo', role: 'member' },
        ],
        platform_roles: ['support'],
      }),
    ).toEqual([
      { key: 'club', href: ORG_PANEL_PATHS.club },
      { key: 'university', href: ORG_PANEL_PATHS.university },
      { key: 'admin', href: ADMIN_PATH },
    ]);
  });
});
