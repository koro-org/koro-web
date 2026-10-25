import 'server-only';

import { getLocale } from 'next-intl/server';
import { cache } from 'react';

import { redirect } from '@/i18n/navigation';
import { type getMeResponse, getGetMeUrl } from '@/lib/api/generated/endpoints/identity/identity';
import type { MeDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';
import { LOGIN_PATH } from '@/lib/routes';

/**
 * Oturumdaki kullanıcı (`getMe`), istek başına bir kez (React `cache`: yalnız bu isteğin ömrü; "use cache" değil,
 * kişisel veri istekler arası önbelleğe girmez). Gösterim içindir; yetki kararı Go'da. Oturum geçersizse (401;
 * cookie süresi dolmuş ya da kapatılmış) giriş sayfasına yönlendirir.
 */
export const getCurrentUser = cache(async (): Promise<MeDTO> => {
  try {
    return okData(await serverFetch<getMeResponse>(getGetMeUrl()));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect({ href: LOGIN_PATH, locale: await getLocale() });
    }
    throw error;
  }
});
