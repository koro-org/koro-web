import 'server-only';

import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import { type getMeResponse, getGetMeUrl } from '@/lib/api/generated/endpoints/identity/identity';
import type { MeDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { hasSessionCookie, serverFetch } from '@/lib/api/server';

/**
 * Oturumdaki kullanıcı (`getMe`), istek başına bir kez (React `cache`: yalnız bu isteğin ömrü; "use cache" değil,
 * kişisel veri istekler arası önbelleğe girmez). Gösterim içindir; yetki kararı Go'da. Oturum geçersizse (401;
 * cookie süresi dolmuş ya da kapatılmış) giriş sayfasına yönlendirir (`fetchMine`).
 */
export const getCurrentUser = cache(async (): Promise<MeDTO> =>
  fetchMine<getMeResponse>(getGetMeUrl()),
);

/**
 * Public kabuk için oturumdaki kullanıcı (WEB-094: üst çubukta giriş bağlantıları mı, hesap menüsü mü). Cookie yoksa Go
 * sorulmaz; oturum geçersizse ya da okuma başarısızsa `null` (yönlendirme yok: public sayfa oturumsuz da açılır).
 * İstek başına bir kez (React `cache`).
 */
export const getOptionalUser = cache(async (): Promise<MeDTO | null> => {
  if (!(await hasSessionCookie())) return null;
  try {
    return okData(await serverFetch<getMeResponse>(getGetMeUrl()));
  } catch {
    return null;
  }
});
