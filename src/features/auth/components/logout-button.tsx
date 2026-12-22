'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { LOGOUT_WEB_PUSH_TIMEOUT_MS, removeWebPush, withTimeout } from '@/features/web-push/client';
import { getPathname } from '@/i18n/navigation';
import { useDeleteCurrentSession } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/key-translator';
import { hardNavigate } from '@/lib/hard-navigate';
import { LOGIN_PATH } from '@/lib/routes';

import { useClearSessionState } from '../session-cleanup';

/**
 * Çıkış (`deleteCurrentSession`): Go oturumu kapatır ve cookie'yi siler. Ardından istemci önbelleği temizlenir ve
 * giriş sayfasına tam sayfa geçilir. Oturum zaten geçersizse (401) sonuç aynıdır. Sekme deposundaki şirket sepetleri
 * de silinir (WEB-028: ortak bilgisayarda çıkıştan sonra kalmaz). `onLoggedOut` verilirse giriş sayfasına geçilmez,
 * sayfa yerinde kalır (davet kabulünde "başka hesapla giriş yap", WEB-034). Bu tarayıcının web push aboneliği oturum
 * kapanmadan önce Go'dan silinir ve tarayıcıda kapatılır (WEB-058: ortak bilgisayarda bildirim sonraki kişiye gitmez);
 * bu adım çıkışı en çok `LOGOUT_WEB_PUSH_TIMEOUT_MS` bekletir, hatası çıkışı durdurmaz.
 *
 * `useLogout` akışı `LogoutButton` ve üst çubuktaki hesap menüsü (WEB-094) ve panel kabuğunun kullanıcı menüsü (WEB-095) paylaşır: `logout()` bir kez çalışır (art
 * arda tıklama yeni istek açmaz); başarısızsa sorun iletisinin anahtarını döndürür (`errorKey`, `tk` ile çevrilir).
 */
export function useLogout({ onLoggedOut }: { onLoggedOut?: () => void } = {}) {
  const { tk, has } = useKeyTranslator();
  const locale = useLocale();
  const clearSessionState = useClearSessionState();
  const { mutateAsync, isPending } = useDeleteCurrentSession();
  const inFlight = useRef(false);
  const [errorKey, setErrorKey] = useState<string>();

  const logout = async (): Promise<string | undefined> => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setErrorKey(undefined);
    await withTimeout(removeWebPush(), LOGOUT_WEB_PUSH_TIMEOUT_MS).catch(() => undefined);
    try {
      await mutateAsync();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        const key = problemMessageKey(error, has);
        setErrorKey(key);
        inFlight.current = false;
        return key;
      }
    }
    clearSessionState();
    if (onLoggedOut) {
      inFlight.current = false;
      onLoggedOut();
      return undefined;
    }
    hardNavigate(getPathname({ href: LOGIN_PATH, locale }));
    return undefined;
  };

  return { logout, isPending, errorKey, tk };
}

export function LogoutButton({ onLoggedOut }: { onLoggedOut?: () => void } = {}) {
  const t = useTranslations('auth.session');
  const { logout, isPending, errorKey, tk } = useLogout({ onLoggedOut });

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

/**
 * Yalın üst çubuktaki çıkış (koro-design `basvuru.html` `p5-bag`, koro-design#3 D12): bağlantı görünümlü düğme, aynı
 * `useLogout` akışı. Hata iletisi düğmenin altında.
 */
export function LogoutLink() {
  const t = useTranslations('auth.session');
  const { logout, isPending, errorKey, tk } = useLogout();

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void logout()}
        aria-disabled={isPending || undefined}
        className="inline-flex min-h-11 min-w-11 items-center rounded-sm font-semibold text-primary underline underline-offset-3 hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-9"
      >
        {t('logout')}
      </button>
      {errorKey ? (
        <p role="alert" className="m-0 text-sm font-medium text-destructive">
          {tk(errorKey)}
        </p>
      ) : null}
    </div>
  );
}
