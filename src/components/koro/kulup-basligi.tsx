import { BadgeCheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { PublicImage } from '@/features/public/components/public-image';
import { cn } from '@/lib/utils';

import { KirpmaKapak } from './kirpma-kapak';
import { Amblem } from './kulup-karti';

/** Başlığın görünüm modeli (kulüp ya da üniversite; eşleme kendi alanında). */
export type KulupBasligiVerisi = {
  /** Kararlı kimlik: yedek bant kadrajı ve amblem rengi (kulüp/üniversite kimliği). */
  id: string;
  name: string;
  /** Logo yoksa amblemde yazılan kısaltma ("YTÜ"); verilmezse adın baş harfleri. */
  abbr?: string;
  logoUrl?: string;
  /** Kapak fotoğrafı (kalıcı public medya); yoksa `KirpmaKapak` bandı. */
  coverUrl?: string;
  /** Doğrulama tiki (sahiplenilmiş kulüp, 07 §6.3); `verifiedLabel` erişilebilir adı. */
  verified?: boolean;
  verifiedLabel?: string;
  /** Tek satır bilgi parçaları: "YTÜ · Teknoloji · 1.240 takipçi". Boş parça yazılmaz. */
  meta?: readonly (string | undefined)[];
};

/**
 * Kulüp başlığı (koro-design `KulupBasligi`, 07 §5.1, AS §4.4): kapak ya da marka bandı, bandın altına taşan amblem,
 * sayfanın **tek `h1`'i** (ad + doğrulama tiki), tek satır bilgi, sosyal simgeler (`social`), eylemler (`actions`:
 * "Takip et" tek birincil, ikinciller `⋯`) ve sekmeler (`tabs`, `LinkTabs`). Açıklama paragrafı yok (07 ilke 2;
 * "Hakkında" sekmesinde). Üniversite sayfası da aynı başlığı kullanır (kampüsün keşif sayfası, AS §4.5).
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
    <header data-slot="kulup-basligi" className={cn('mb-6 flex min-w-0 flex-col', className)}>
      <div className="relative h-28 overflow-hidden rounded-koro-kart bg-muted sm:h-44">
        {data.coverUrl ? (
          <PublicImage src={data.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <KirpmaKapak fill decorative ratio="genis" seed={data.id} />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3 px-1 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:px-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Amblem
            name={data.name}
            abbr={data.abbr}
            seed={data.id}
            logoUrl={data.logoUrl}
            className="-mt-[38px] self-start sm:-mt-14 sm:size-28 sm:rounded-[30px] sm:border-[5px] sm:text-4xl"
          />
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="my-0 min-w-0 text-[32px] leading-[38px] font-bold tracking-[-0.02em] break-words sm:text-5xl sm:leading-[52px]">
              {data.name}
            </h1>
            {data.verified ? (
              <BadgeCheckIcon
                role="img"
                aria-label={data.verifiedLabel}
                className="size-7 shrink-0 text-primary"
              />
            ) : null}
          </div>
          {meta ? (
            <p className="m-0 text-[15px] text-muted-foreground tabular-nums">{meta}</p>
          ) : null}
          {social}
        </div>
        {actions ? <div className="shrink-0 sm:pb-1">{actions}</div> : null}
      </div>
      {tabs ? <div className="mt-6 min-w-0">{tabs}</div> : null}
    </header>
  );
}
