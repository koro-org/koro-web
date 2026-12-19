import type { ReactNode } from 'react';

import { HesapKarti } from '@/features/auth/components/hesap';

import { SiteFooter } from './site-footer';
import { SiteLogo } from './site-logo';

/**
 * Giriş, kayıt, doğrulama, şifre sıfırlama, davet ve abonelikten çıkma sayfalarının kabuğu (koro-design S1
 * `koro-hesap`, B12–B16, B31–B32; WEB-110): üstte ortada logo (32 px), ortada tek kart (en çok `--site-kart-dar`;
 * 640 px altında çerçevesiz, üstünde 24 px köşe + çizgi + gölge), altbilgide yalnız hukuki bağlantılar. Yan tanıtım
 * paneli ve menü yok. Kartın içi `koro-hesap__kart` düzenidir: bloklar ve formun alanları 20 px aralıklı, form gönder
 * düğmesi tam genişlik (`koro-hesap__dugme`), alan etiketleri yarı kalın (`koro-alan > label`); seçim grupları
 * çerçevesiz (`koro-alan--grup`), seçenek etiketleri normal ağırlıkta 15 px (`koro-secim`). `<main id="main">` kabuğundur; sayfalar yalnız içerik verir
 * (`features/auth/components/hesap.tsx`: `HesapBaslik`, `HesapDurumu` …).
 */
export function SiteAuthShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="flex justify-center px-(--kenar) pt-6 sm:pt-10">
        <SiteLogo className="[&>svg]:h-8" />
      </header>
      <main id="main" className="flex-1 px-(--kenar) pt-6 pb-8">
        <HesapKarti>{children}</HesapKarti>
      </main>
      <SiteFooter variant="legal" />
    </>
  );
}
