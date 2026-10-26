import 'server-only';

import type { ReactNode } from 'react';

import { guardPage } from '@/lib/api/page-guard';

import { OrgForbidden } from '../components/org-forbidden';

/**
 * Org paneli sayfasının okuma kapısı (WEB-010; ortak kalıp `guardPage`): 403 → anlamlı ekran (`OrgForbidden`: rol yok,
 * MFA gerekli, org askıda …), 404 → `notFound()`. Bütün okumalar `render` içinde beklenir.
 */
export async function guardOrgPage(render: () => Promise<ReactNode>): Promise<ReactNode> {
  return guardPage(render, (code) => <OrgForbidden code={code} />);
}
