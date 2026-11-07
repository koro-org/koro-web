import 'server-only';

import type { ReactNode } from 'react';

import { guardPage } from '@/lib/api/page-guard';

import { AdminForbidden } from '../components/admin-forbidden';

/**
 * Yönetim sayfasının okuma kapısı (WEB-015; ortak kalıp `guardPage`): Go 403 → `AdminForbidden`, 404 → `notFound()`.
 * Bütün okumalar `render` içinde beklenir; dönen JSX yalnız sunum yapar. `forbidden`: sayfanın 403'e özel ekranı (ör.
 * şikâyette taraf, BE-183); `undefined` dönerse ortak ekran.
 */
export async function guardAdminPage(
  render: () => Promise<ReactNode>,
  forbidden?: (code: string | undefined) => ReactNode,
): Promise<ReactNode> {
  return guardPage(render, (code) => forbidden?.(code) ?? <AdminForbidden code={code} />);
}
