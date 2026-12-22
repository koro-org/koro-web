'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { KoroYatayLogo } from '@/components/koro/koro-isaret';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { getPathname } from '@/i18n/navigation';
import { hardNavigate } from '@/lib/hard-navigate';
import { LOGIN_PATH } from '@/lib/routes';
import { takeOverScreen } from '@/lib/screen-takeover';

import {
  closeSession,
  type LogoutFailure,
  markUnfinishedLogout,
  unfinishedLogout,
} from '../logout';
import { useClearSessionState } from '../session-cleanup';
import { HesapDurumu, HesapKarti } from './hesap';

/** Çıkış tamamlanamadı: sayfanın yerine geçen ekranı açar. Tarayıcıdaki veriyi çağıran siler. */
export function showLogoutIncomplete(failure: LogoutFailure): void {
  markUnfinishedLogout(failure);
  takeOverScreen(<LogoutIncomplete initial={failure} />);
}

/**
 * Oturumun kapatılamadığı çıkışın ekranı (WEB-223). Tarayıcıdaki veri silindi, ama çerez `HttpOnly` olduğu için oturum
 * yalnız Go'da kapanır: ekran bunu söyler ve yeniden denemeyi sunar, giriş sayfasına geçip çıkılmış gibi göstermez.
 * - Sayfa ve kabuk çizilmez, sekmenin adı ve açık bildirimler de gider: ortak bilgisayarda kişisel veri kalmasın.
 * - Geri ve ileri tuşu Next'e ulaşmaz (`lib/screen-takeover.ts`).
 */
export function LogoutIncomplete({ initial }: { initial: LogoutFailure }) {
  const t = useTranslations('auth.session.incomplete');
  const locale = useLocale();
  const clearSessionState = useClearSessionState();
  const [failure, setFailure] = useState(initial);
  const [attempt, setAttempt] = useState<'none' | 'running' | 'failed'>('none');
  const title = t('title');

  useEffect(() => {
    document.title = title;
    toast.dismiss();
  }, [title]);

  useEffect(() => {
    // Bellekten açılan bu ekran, çıkış sonradan tamamlandıysa eskidir.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !unfinishedLogout()) window.location.reload();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const retry = async () => {
    if (attempt === 'running') return;
    setAttempt('running');
    const again = await closeSession();
    if (again) {
      markUnfinishedLogout(again);
      setFailure(again);
      setAttempt('failed');
      return;
    }
    markUnfinishedLogout(undefined);
    clearSessionState();
    hardNavigate(getPathname({ href: LOGIN_PATH, locale }));
  };

  return (
    <>
      <header className="flex justify-center px-(--kenar) pt-6 sm:pt-10">
        <KoroYatayLogo className="h-8 w-auto min-w-24" />
      </header>
      <main id="main" className="flex-1 px-(--kenar) pt-6 pb-8">
        <HesapKarti>
          <HesapDurumu
            icon="hata"
            tone="hata"
            title={title}
            headingRef={focusOnMount}
            role="alert"
            action={
              <>
                <button
                  type="button"
                  onClick={() => void retry()}
                  aria-disabled={attempt === 'running' || undefined}
                  className={buttonVariants()}
                >
                  {t('retry')}
                </button>
                <p role="status" className="m-0 min-h-6 text-base leading-6">
                  {attempt === 'running' ? t('retrying') : null}
                  {attempt === 'failed' ? t('stillOpen') : null}
                </p>
              </>
            }
          >
            {t(failure)}
          </HesapDurumu>
        </HesapKarti>
      </main>
    </>
  );
}
