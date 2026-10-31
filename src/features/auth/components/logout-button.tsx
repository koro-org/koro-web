'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { getPathname } from '@/i18n/navigation';
import { useDeleteCurrentSession } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { hardNavigate } from '@/lib/hard-navigate';
import { LOGIN_PATH } from '@/lib/routes';

import { useClearSessionState } from '../session-cleanup';

/**
 * Çıkış (`deleteCurrentSession`): Go oturumu kapatır ve cookie'yi siler. Ardından istemci önbelleği temizlenir ve
 * giriş sayfasına tam sayfa geçilir. Oturum zaten geçersizse (401) sonuç aynıdır. Sekme deposundaki şirket sepetleri
 * de silinir (WEB-028: ortak bilgisayarda çıkıştan sonra kalmaz). `onLoggedOut` verilirse giriş sayfasına geçilmez,
 * sayfa yerinde kalır (davet kabulünde "başka hesapla giriş yap", WEB-034).
 */
export function LogoutButton({ onLoggedOut }: { onLoggedOut?: () => void } = {}) {
  const t = useTranslations('auth.session');
  const { tk, has } = useKeyTranslator();
  const locale = useLocale();
  const clearSessionState = useClearSessionState();
  const { mutateAsync, isPending } = useDeleteCurrentSession();
  const inFlight = useRef(false);
  const [errorKey, setErrorKey] = useState<string>();

  const logout = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setErrorKey(undefined);
    try {
      await mutateAsync();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        setErrorKey(problemMessageKey(error, has));
        inFlight.current = false;
        return;
      }
    }
    clearSessionState();
    if (onLoggedOut) {
      inFlight.current = false;
      onLoggedOut();
      return;
    }
    hardNavigate(getPathname({ href: LOGIN_PATH, locale }));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void logout()}
        aria-disabled={isPending || undefined}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        {t('logout')}
      </button>
      {errorKey ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {tk(errorKey)}
        </p>
      ) : null}
    </>
  );
}
