import type { ReactNode } from 'react';

import { UcSes } from '@/components/ui/uc-ses';
import { cn } from '@/lib/utils';

/** İskelet çizgisi: genişlik oran sınıfından (`koro-oran-N` → `w-(--oran)`), satır içi stil yok. */
function Cizgi({
  oran,
  baslik = false,
}: {
  oran: 'koro-oran-80' | 'koro-oran-60' | 'koro-oran-40';
  baslik?: boolean;
}) {
  return (
    <span
      className={cn(
        'block w-(--oran) bg-muted',
        baslik ? 'h-5 rounded-[10px]' : 'h-3.5 rounded-[7px]',
        oran,
      )}
    />
  );
}

/**
 * İskelet kart (koro-design `Iskelet` / `koro-iskelet`, WEB-107): içerik gelene kadar kartın biçimini tutar. Kapak
 * (170 px açık mavi) + başlık ve iki satır çizgisi; nabız yok (sistemin tek hareketi üç ses). Ekranda tek bir kart
 * `live` olur: kapağında canlı üç ses (`role="img"`, "Yükleniyor") ve metni (`label`, "Etkinlikler yükleniyor…");
 * öbürleri süstür (`aria-hidden`). Dönen gösterge yok. `kapaksiz`: kapağı olmayan kartların (kulüp, şirket) iskeleti;
 * yükseklik `className`'den, gerçek kartınki kadar (WEB-211). Canlı kartta üç ses ve metin kartı doldurur.
 */
export function IskeletKart({
  live = false,
  label,
  liveLabel,
  kapaksiz = false,
  className,
}: {
  live?: boolean;
  /** Canlı kartın kapak metni (görünür). */
  label?: ReactNode;
  /** Canlı üç sesin ekran okuyucu adı ("Yükleniyor"). */
  liveLabel?: string;
  kapaksiz?: boolean;
  className?: string;
}) {
  const kapak = !kapaksiz || live;
  return (
    <div
      data-slot="iskelet"
      aria-hidden={live ? undefined : true}
      className={cn(
        'overflow-hidden rounded-koro-kart bg-card ring-[1.5px] ring-border ring-inset',
        className,
      )}
    >
      {kapak ? (
        <div
          className={cn(
            'flex flex-col items-center justify-center gap-3.5 bg-muted text-sm text-muted-foreground',
            kapaksiz ? 'h-full' : 'h-[170px]',
          )}
        >
          {live ? (
            <>
              <UcSes animated label={liveLabel} className="w-16" />
              {label ? <span>{label}</span> : null}
            </>
          ) : null}
        </div>
      ) : null}
      {kapaksiz && live ? null : (
        <div
          className={cn(
            'flex flex-col gap-3 px-6.5',
            kapaksiz ? 'h-full justify-center' : 'pt-6 pb-7',
          )}
        >
          <Cizgi oran="koro-oran-80" baslik />
          <Cizgi oran="koro-oran-60" />
          <Cizgi oran="koro-oran-40" />
        </div>
      )}
    </div>
  );
}

/**
 * Yükleniyor listesi (koro-design S1 `koro-iskelet-satirlar`): `count` iskelet kart; ilki canlı. Liste `aria-label`
 * ile adlanır ("Yükleniyor"); kabın `aria-busy`'si çağıranın.
 */
export function IskeletListesi({
  count = 4,
  label,
  liveLabel,
  kart,
  className,
}: {
  count?: number;
  /** Listenin adı ve canlı üç sesin adı ("Yükleniyor"). */
  liveLabel: string;
  /** Canlı kartın görünür metni ("Etkinlikler yükleniyor…"). */
  label?: ReactNode;
  /** Kartın biçimi (`IskeletKart` `kapaksiz`, `className`); verilmezse kapaklı kart. */
  kart?: { kapaksiz?: boolean; className?: string };
  className?: string;
}) {
  return (
    <ul aria-label={liveLabel} className={cn('m-0 grid list-none gap-3 p-0', className)}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <IskeletKart live={i === 0} label={label} liveLabel={liveLabel} {...kart} />
        </li>
      ))}
    </ul>
  );
}
