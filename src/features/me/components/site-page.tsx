import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Kişisel alanın sayfa parçaları (WEB-111; koro-design S1 `koro-liste-sayfa`, `koro-form-sayfa`, `koro-durum`,
 * `koro-durum-cipi`, `koro-ayar-kart`). Bildirimler, Mesajlar, Kulüplerim, Profil, Ayarlar, Gizlilik ve Duyurular aynı
 * ölçüleri kullanır; ham renk yok, yalnız tema token'ları.
 */

/** Sayfa genişlikleri: liste 760 px (Bildirimler, Duyurular), form 720 px (Kulüplerim, Profil, Gönderi). */
export const SAYFA_GENISLIGI = {
  liste: 'mx-auto w-full max-w-[760px]',
  form: 'mx-auto w-full max-w-[720px]',
} as const;

/** Sayfa başlığı (`baslik-1`: 48/52, 640 altında 32/38). Her görünür hâlde tek `h1`. */
export const sayfaBasligiClassName =
  'my-0 pt-2 pb-5 text-[32px] leading-[38px] font-bold tracking-[-0.03em] break-words sm:pt-0 sm:text-5xl sm:leading-[52px] sm:tracking-[-0.035em]';

export function SayfaBasligi({ className, ...props }: ComponentProps<'h1'>) {
  return <h1 className={cn(sayfaBasligiClassName, className)} {...props} />;
}

/** Görünmez sayfa başlığı (yükleniyor ve hata hâllerinde başlık sırası atlamasın diye; prototip `proto-gizli`). */
export function GizliBaslik({ children }: { children: ReactNode }) {
  return <h1 className="sr-only">{children}</h1>;
}

/** Başlık + sağda tek eylem (Bildirimler: "Tümünü okundu say"). */
export function SayfaUst({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-5 [&>h1]:pb-0">
      {children}
    </div>
  );
}

/** Durum rozeti (DS `koro-durum`): metin her zaman durumu söyler; renk yalnız ek ipucu. */
const DURUM = {
  kayitli: 'bg-koro-limon text-koro-limon-ustu',
  bekleme: 'bg-secondary text-secondary-foreground',
  yeni: 'bg-koro-mor text-koro-mor-ustu',
  dolu: 'px-[13px] py-1.5 text-muted-foreground ring-[1.5px] ring-input ring-inset',
} as const;

export type KoroDurumTuru = keyof typeof DURUM;

export function KoroDurum({
  tur,
  children,
  className,
}: {
  tur: KoroDurumTuru;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      data-slot="koro-durum"
      data-tur={tur}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3.5 py-[7px] text-sm leading-[18px] font-semibold whitespace-nowrap [&_svg]:size-[15px] [&_svg]:shrink-0',
        DURUM[tur],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Küçük durum çipi (öneri `koro-durum-cipi`): "Güvenlik", "Tanıtım", tür adı, öneri nedeni. */
const CIP = {
  notr: 'bg-secondary text-secondary-foreground',
  vurgu: 'bg-secili-zemin text-primary',
  uyari: 'bg-warning text-warning-foreground',
} as const;

export function DurumCipi({
  ton = 'notr',
  children,
  className,
}: {
  ton?: keyof typeof CIP;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      data-slot="durum-cipi"
      className={cn(
        'inline-flex min-h-6 w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs leading-4 font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
        CIP[ton],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Ayar kartı (öneri `koro-ayar-kart`): başlıklı bölüm; girdiler kart genişliğinde; tehlikeli işlem kartı hata çizgili. */
export const ayarKartiClassName =
  'flex min-w-0 flex-col gap-4 rounded-koro-kart bg-card p-5 ring-[1.5px] ring-border ring-inset [&>*]:mb-0 [&_:is(input,select,textarea,[data-slot=native-select-wrapper])]:max-w-none';

export function AyarKarti({
  id,
  title,
  children,
  tehlike = false,
  className,
}: {
  /** Başlığın kimliği (bölüm `aria-labelledby`); çapa olarak da kullanılır. */
  id: string;
  title: ReactNode;
  children: ReactNode;
  tehlike?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(ayarKartiClassName, tehlike && 'ring-destructive', className)}
    >
      <h2 id={id} className="my-0 text-xl leading-[26px] font-bold tracking-[-0.02em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Kartın düz metni (`koro-ayar-metin`). */
export function AyarMetni({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      className={cn('my-0 text-[15px] leading-[23px] text-muted-foreground', className)}
      {...props}
    />
  );
}

/** Bölüm başlığı (Gizlilik `koro-gizlilik__baslik`): çizgi başlıkta değil, altındaki satırın üstünde. */
export function BolumBasligi({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-0 mb-0 pb-3 text-[22px] leading-7 font-bold tracking-[-0.015em]">
      {children}
    </h2>
  );
}

/** Ayırıcı çizgili liste satırları (`koro-ayar-satiri`). */
export const ayarSatiriClassName =
  'flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b py-3 last:border-b-0';
