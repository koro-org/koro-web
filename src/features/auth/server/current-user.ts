import 'server-only';

import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import { type getMeResponse, getGetMeUrl } from '@/lib/api/generated/endpoints/identity/identity';
import type { MeDTO } from '@/lib/api/generated/model';

/**
 * Oturumdaki kullanıcı (`getMe`), istek başına bir kez (React `cache`: yalnız bu isteğin ömrü; "use cache" değil,
 * kişisel veri istekler arası önbelleğe girmez). Gösterim içindir; yetki kararı Go'da. Oturum geçersizse (401;
 * cookie süresi dolmuş ya da kapatılmış) giriş sayfasına yönlendirir (`fetchMine`).
 */
export const getCurrentUser = cache(async (): Promise<MeDTO> =>
  fetchMine<getMeResponse>(getGetMeUrl()),
);
