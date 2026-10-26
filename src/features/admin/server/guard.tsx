import 'server-only';

import type { ReactNode } from 'react';

import { guardPage } from '@/lib/api/page-guard';

import { AdminForbidden } from '../components/admin-forbidden';

/**
 * Yönetim sayfasının okuma kapısı (WEB-015; ortak kalıp `guardPage`): Go 403 → `AdminForbidden`, 404 → `notFound()`.
 * Bütün okumalar `render` içinde beklenir; dönen JSX yalnız sunum yapar.
 */
export async function guardAdminPage(render: () => Promise<ReactNode>): Promise<ReactNode> {
  return guardPage(render, (code) => <AdminForbidden code={code} />);
}
