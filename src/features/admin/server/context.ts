import 'server-only';

import { cache } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { type ReauthKind, reauthKind } from '@/features/security/reauth-kind';
import { initLocale } from '@/i18n/server';

import { type PlatformRole, platformRolesOf } from '../roles';

/**
 * Yönetim paneli bağlamı (WEB-015): oturumdaki kullanıcının kimliği, platform rolleri (`getMe.platform_roles`, menü
 * ve düğme **ipucu**) ve MFA durumu (yeniden doğrulama kanıtı türü; platform rolleri MFA'lı oturum ister, 03 §6.4).
 * İstek başına bir kez (React `cache`; "use cache" değil). Yetki kararı değildir: rolü
 * olmayana sayfa kapısı (`guardAdminPage`, `guardAdminAction`) yalnız doğru iletiyi gösterir, her uçta karar Go'nun.
 */
export type AdminContext = {
  userId: string;
  roles: PlatformRole[];
  mfaEnabled: boolean;
  reauth: ReauthKind;
};

export const loadAdminContext = cache(async (): Promise<AdminContext> => {
  const me = await getCurrentUser();
  return {
    userId: me.user_id,
    roles: platformRolesOf(me.platform_roles),
    mfaEnabled: me.mfa_enabled,
    reauth: reauthKind(me.mfa_enabled),
  };
});

/** Yönetim rotalarının parametreleri (`[locale]/(admin)/admin/…`). */
export type AdminRouteParams<Extra extends Record<string, string> = Record<never, string>> = {
  params: Promise<{ locale: string } & Extra>;
};

/** Yönetim sayfası başı: dil + bağlam. */
export async function openAdminPage(params: AdminRouteParams['params']): Promise<AdminContext> {
  await initLocale(params);
  return loadAdminContext();
}
