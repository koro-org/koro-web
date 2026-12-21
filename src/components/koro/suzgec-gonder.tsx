import { type VariantProps } from 'class-variance-authority';

import { buttonVariants } from '@/components/ui/button';

type SuzgecGonderProps = {
  /** Düğmenin adı ("Uygula"). */
  children: string;
  variant?: VariantProps<typeof buttonVariants>['variant'];
};

/**
 * Yalnız seçici ve onay kutusundan oluşan süzgecin gönder düğmesi (WEB-195, koro-design E52): JS açıkken seçim zaten
 * hemen uygulanır (`FilterAutoSubmit`; hidrasyondan önceki seçim de bağlanınca gönderilir), düğme yalnız JS'siz okura
 * çizilir. Sunucu bileşeni; `<noscript>` içeriği tarayıcıda düğüm olmaz, yer de kaplamaz.
 */
export function SuzgecGonder({ children, variant = 'secondary' }: SuzgecGonderProps) {
  return (
    <noscript>
      <button type="submit" className={buttonVariants({ variant, size: 'sm' })}>
        {children}
      </button>
    </noscript>
  );
}

/**
 * Metin alanı da olan süzgecin gönder düğmesi (şirket takvimi): yazılan metin kendiliğinden uygulanmaz ve iki metin
 * alanlı formda Enter bir gönder düğmesi ister, bu yüzden `<noscript>`'e giremez. JS açıkken metin alanları boşken
 * görünmez (klavyeyle odaklanınca görünür), metin yazılınca ya da adreste metin süzgeci varken (`aktif`; silineni
 * uygulamak için) görünür. JS'siz hep görünür. Kural `globals.css`'te; metin alanlarının yer tutucusu olmalı.
 */
export function SuzgecMetinGonder({
  children,
  variant = 'secondary',
  aktif,
}: SuzgecGonderProps & { aktif: boolean }) {
  return (
    <button
      type="submit"
      data-slot="suzgec-metin-gonder"
      data-aktif={aktif ? '' : undefined}
      className={buttonVariants({ variant, size: 'sm' })}
    >
      {children}
    </button>
  );
}
