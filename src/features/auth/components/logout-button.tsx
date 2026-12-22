'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { getPathname } from '@/i18n/navigation';
import { hardNavigate } from '@/lib/hard-navigate';
import { LOGIN_PATH } from '@/lib/routes';

import { closeSession, type LogoutFailure, watchUnfinishedLogout } from '../logout';
import { useClearSessionState } from '../session-cleanup';
import { showLogoutIncomplete } from './logout-incomplete';

/**
 * Çıkış (`closeSession`): Go oturumu kapatır ve cookie'yi siler. Ardından istemci önbelleği temizlenir ve
 * giriş sayfasına tam sayfa geçilir. Oturum zaten geçersizse (401) sonuç aynıdır. Sekme deposundaki şirket sepetleri
 * de silinir (WEB-028: ortak bilgisayarda çıkıştan sonra kalmaz). Bu tarayıcının web push aboneliği oturum
 * kapanmadan önce Go'dan silinir ve tarayıcıda kapatılır (WEB-058: ortak bilgisayarda bildirim sonraki kişiye gitmez);
 * bu adım çıkışı en çok `LOGOUT_WEB_PUSH_TIMEOUT_MS` bekletir, hatası çıkışı durdurmaz.
 *
 * Oturum kapatılamazsa (ağ hatası, 5xx …; WEB-223) tarayıcıdaki veri yine silinir ve sayfanın yerine durumu söyleyen
 * ekran gelir (`LogoutIncomplete`). `onLoggedOut` verilirse giriş sayfasına geçilmez, sayfa yerinde kalır (davet
 * kabulünde "başka hesapla giriş yap", WEB-034); başarısızlık da yerinde söylenir (`failure`), davet kaybolmasın.
 *
 * `useLogout` akışını `LogoutButton`, `LogoutLink`, üst çubuktaki hesap menüsü (WEB-094) ve panel kabuğunun kullanıcı
 * menüsü (WEB-095) paylaşır: `logout()` bir kez çalışır (art arda tıklama yeni istek açmaz).
 */
export function useLogout({ onLoggedOut }: { onLoggedOut?: () => void } = {}) {
  const locale = useLocale();
  const clearSessionState = useClearSessionState();
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  const [failure, setFailure] = useState<LogoutFailure>();

  useEffect(
    () =>
      watchUnfinishedLogout((found) => {
        clearSessionState();
        showLogoutIncomplete(found);
      }),
    [clearSessionState],
  );

  const logout = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailure(undefined);
    const failed = await closeSession();
    clearSessionState();
    if (!onLoggedOut) {
      if (failed) showLogoutIncomplete(failed);
      else hardNavigate(getPathname({ href: LOGIN_PATH, locale }));
      return;
    }
    inFlight.current = false;
    setPending(false);
    setFailure(failed);
    if (!failed) onLoggedOut();
  };

  return { logout, isPending, failure };
}

/** Yerinde çıkış düğmesi (davet kabulü). Oturum kapatılamazsa ileti düğmenin altında; aynı düğme yeniden dener. */
export function LogoutButton({ onLoggedOut }: { onLoggedOut: () => void }) {
  const t = useTranslations('auth.session');
  const { logout, isPending, failure } = useLogout({ onLoggedOut });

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
      {failure ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t(`incomplete.${failure}`)}
        </p>
      ) : null}
    </>
  );
}

/**
 * Yalın üst çubuktaki çıkış (koro-design `basvuru.html` `p5-bag`, koro-design#3 D12): bağlantı görünümlü düğme, aynı
 * `useLogout` akışı.
 */
export function LogoutLink() {
  const t = useTranslations('auth.session');
  const { logout, isPending } = useLogout();

  return (
    <button
      type="button"
      onClick={() => void logout()}
      aria-disabled={isPending || undefined}
      className="inline-flex min-h-11 min-w-11 items-center rounded-sm font-semibold text-primary underline underline-offset-3 hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-9"
    >
      {t('logout')}
    </button>
  );
}
