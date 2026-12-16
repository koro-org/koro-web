import type { ReactNode } from 'react';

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
      <div className="flex flex-1 flex-col items-center px-(--kenar) pt-6 pb-8">
        <main
          id="main"
          data-slot="hesap-kart"
          className="flex w-full max-w-(--site-kart-dar) flex-col gap-5 sm:rounded-koro-kart sm:bg-card sm:p-8 sm:shadow-card sm:ring-[1.5px] sm:ring-border sm:ring-inset [&_form]:my-0 [&_form]:flex [&_form]:flex-col [&_form]:gap-5 [&_form_button[type=submit]]:w-full [&_label]:font-semibold [&_input+label]:font-normal [&_fieldset_label]:font-normal [&_fieldset_label]:text-[15px] [&_fieldset]:rounded-none [&_fieldset]:border-0 [&_fieldset]:p-0 [&_legend]:mb-1 [&_legend]:px-0 [&>*]:my-0 [&_form>*]:my-0"
        >
          {children}
        </main>
      </div>
      <SiteFooter variant="legal" />
    </>
  );
}
