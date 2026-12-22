import 'server-only';

import type { ReactNode } from 'react';

import { guardPage } from '@/lib/api/page-guard';

import { AdminForbidden } from '../components/admin-forbidden';
import { type AdminAction, canHint } from '../roles';
import { loadAdminContext } from './context';

/**
 * Yönetim sayfasının okuma kapısı (WEB-015; ortak kalıp `guardPage`): Go 403 → `AdminForbidden`, 404 → `notFound()`.
 * Bütün okumalar `render` içinde beklenir; dönen JSX yalnız sunum yapar. `forbidden`: sayfanın 403'e özel ekranı (ör.
 * şikâyette taraf, BE-183); `undefined` dönerse ortak ekran.
 *
 * Platform rolü olmayan hesaba okuma yapılmadan aynı ekran (WEB-207): herkese açık uçtan okuyan sayfa (hizmetler,
 * metinler, kuruluş kaydı) yönetim çerçevesinde açılmasın. Bu yalnız doğru iletidir, yetki her uçta Go'da.
 */
export async function guardAdminPage(
  render: () => Promise<ReactNode>,
  forbidden?: (code: string | undefined) => ReactNode,
): Promise<ReactNode> {
  const { roles } = await loadAdminContext();
  if (roles.length === 0) return <AdminForbidden />;
  return guardPage(render, (code) => forbidden?.(code) ?? <AdminForbidden code={code} />);
}

/**
 * Go'nun sunucuda reddedeceği bir okuması olmayan yönetim sayfası (yalnız arama ya da oluşturma formu; WEB-207):
 * eylemin rol ipucu (`ADMIN_ACTIONS`, menüyle aynı tablo) yoksa boş form yerine `AdminForbidden`. Asıl karar yine
 * formun isteğinde Go'nun.
 */
export async function guardAdminAction(
  action: AdminAction,
  render: () => Promise<ReactNode>,
): Promise<ReactNode> {
  const { roles } = await loadAdminContext();
  return canHint(roles, action) ? guardAdminPage(render) : <AdminForbidden />;
}
