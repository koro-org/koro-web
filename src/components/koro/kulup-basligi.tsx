import { BadgeCheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { PublicImage } from '@/features/public/components/public-image';
import { cn } from '@/lib/utils';

import { KoroIsaret } from './koro-isaret';
import { Amblem } from './kulup-karti';

/** Başlığın görünüm modeli (kulüp ya da üniversite; eşleme kendi alanında). */
export type KulupBasligiVerisi = {
  /** Kararlı kimlik: amblem rengi (kulüp/üniversite kimliği). */
  id: string;
  name: string;
  /** Logo yoksa amblemde yazılan kısaltma ("YTÜ"); verilmezse adın baş harfleri. */
  abbr?: string;
  logoUrl?: string;
  /** Kapak fotoğrafı (kalıcı public medya), yoksa marka bandı. */
  coverUrl?: string;
  /** Kulüp sayfasında beyaz, diğer profillerde mandalina. */
  band?: 'white' | 'orange';
  /** Doğrulama tiki (sahiplenilmiş kulüp, 07 §6.3); `verifiedLabel` erişilebilir adı. */
  verified?: boolean;
  verifiedLabel?: string;
  /** Tek satır bilgi parçaları: "İTÜ · Sanat". Boş parça yazılmaz. */
  meta?: readonly (string | undefined)[];
  /** Bilgi satırının başındaki simge (üniversitede konum). */
  metaIcon?: ReactNode;
};

/**
 * Kulüp başlığı (koro-design S1 `koro-kulup-basligi koro-profil-basligi`; WEB-100 → WEB-109): açık mavi zeminli,
 * köşeli kutu. Üstte kapak ya da marka bandı (96 px, 768 px üstünde 160 px), bandın altına taşan amblem (72 → 112 px),
 * sayfanın **tek `h1`'i** (ad + doğrulama tiki), tek satır bilgi, sağda eylemler (`actions`: "Takip et" tek birincil,
 * paylaş simgesi) ve kutunun altında çizgiyle ayrılmış sekmeler (`tabs`, `LinkTabs`). Açıklama paragrafı yok ("Hakkında"
 * sekmesinde). Üniversite sayfası da aynı başlığı kullanır. Kutu taşanı kesmez (`⋯` menüsü altına taşar); köşeyi kapak
 * kendi keser.
 */
export function KulupBasligi({
  data,
  social,
  actions,
  tabs,
  className,
}: {
  data: KulupBasligiVerisi;
  social?: ReactNode;
  actions?: ReactNode;
  tabs?: ReactNode;
  className?: string;
}) {
  const meta = (data.meta ?? []).filter(Boolean).join(' · ');
  return (
    <header
      data-slot="kulup-basligi"
      className={cn(
        'flex min-w-0 flex-col rounded-koro-pano bg-secondary text-foreground',
        className,
      )}
    >
      <div
        className={cn(
          'relative h-24 overflow-hidden rounded-t-koro-pano md:h-40',
          data.band === 'white' ? 'bg-koro-beyaz' : 'bg-koro-mandalina',
        )}
      >
        {data.coverUrl ? (
          <PublicImage src={data.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <KoroIsaret
            tone={data.band === 'white' ? 'sabit-renkli' : 'renkli'}
            className="absolute -top-22.5 -left-22.5 w-95 max-w-none md:-top-37.5 md:-left-75 md:w-205"
          />
        )}
      </div>
      <div className={cn('flex flex-wrap items-end gap-x-4 gap-y-3 px-5 pb-4 md:px-10 md:pb-5')}>
        <Amblem
          name={data.name}
          abbr={data.abbr}
          seed={data.id}
          logoUrl={data.logoUrl}
          className="-mt-9 size-18 rounded-[20px] border-4 border-secondary text-2xl md:-mt-14 md:size-28 md:rounded-[30px] md:border-[5px] md:text-4xl"
        />
        <div className="min-w-0 flex-[1_1_220px]">
          <h1 className="m-0 flex flex-wrap items-center gap-2 text-[26px] leading-[1.1] font-bold tracking-[-0.03em] text-balance break-words md:text-4xl">
            {data.name}
            {data.verified ? (
              <BadgeCheckIcon
                role="img"
                aria-label={data.verifiedLabel}
                className="size-6 shrink-0 text-primary"
              />
            ) : null}
          </h1>
          {meta ? (
            <p className="mt-1 mb-0 flex flex-wrap items-center gap-1.5 text-[15px] text-muted-foreground">
              {data.metaIcon}
              {meta}
            </p>
          ) : null}
          {social}
        </div>
        {actions ? (
          // 768 px altında ilk satır "Takip et" (kalan genişlik) + paylaş + `⋯`, ikinci satır tam genişlik "Kulübe katıl"
          // (E24, geçici sıralama): `order` yalnız burada; DOM ve sekme sırası geniş ekranla aynı.
          <div
            className={cn(
              'relative flex flex-[1_1_100%] flex-wrap items-center gap-2 md:flex-none md:gap-3',
              'max-md:[&>:is(a,button):first-child]:flex-1 max-md:[&>:is(a,button):first-child]:px-4 max-md:[&>:is(a,button):first-child]:whitespace-nowrap',
              'max-md:[&>[data-slot=more-actions]]:order-1',
              'max-md:[&>[data-slot=org-join]]:order-2 max-md:[&>[data-slot=org-join]]:basis-full max-md:[&>[data-slot=org-join]>:is(a,button)]:w-full',
              '[&_[data-slot=share-button]]:size-12.5 [&_[data-slot=share-button]_svg]:size-5',
              '[&>:is(a,button)_svg]:size-4.5',
            )}
          >
            {actions}
          </div>
        ) : null}
      </div>
      {tabs ? (
        // S1 `koro-sekmeler--panel`: 16 px sekme adı, yan dolgu yok, aralık 32 px; limon nokta alttan 7 px.
        <div className="border-t-[1.5px] px-5 md:px-10 [&_[data-slot=link-tabs]]:mb-0 [&_a]:px-0 [&_a]:pt-3.5 [&_a]:pb-5.5 [&_a]:text-base [&_a]:after:bottom-[7px] [&_ul]:gap-8 [&_ul]:border-b-0">
          {tabs}
        </div>
      ) : null}
    </header>
  );
}
