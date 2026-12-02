import type { ReactNode } from 'react';

import { UcSes } from '@/components/ui/uc-ses';
import { cn } from '@/lib/utils';

/**
 * Yedek kapak (07 Ç-14; koro-design `KirpmaKapak`): afişi ya da kapağı olmayan etkinliğin görseli. Üç sesin
 * büyütülmüş, çerçeveden taşan bir parçası ve sol altta düzenleyen adı çipi. Kadraj `seed`'den (kulüp kimliği)
 * kararlı seçilir: aynı kulüp her yerde aynı kapağı alır.
 *
 * **Geçici yerel kopya (WEB-099):** ortak `src/components/koro/kirpma-kapak.tsx` WEB-097'de yazılıyor; o merge olunca
 * bu dosya silinir, çağıranlar ortak bileşene geçer (ad ve prop'lar aynı tutuldu: `seed`, `label`, `decorative`,
 * `className`).
 */
const FRAMES = [
  { background: 'bg-card', ses: 'w-[260%] -left-[80%] top-[18%]' },
  { background: 'bg-koro-derin-mavi', ses: 'w-[300%] -left-[163%] top-[30%]' },
  { background: 'bg-secondary', ses: 'w-[240%] -left-[20%] top-[40%]' },
  { background: 'bg-koro-gece', ses: 'w-[360%] -left-[130%] -top-[10%]' },
] as const;

/** Dizgiden kararlı küçük özet (FNV-1a). */
function seedIndex(seed: string, modulo: number): number {
  let hash = 0x811c9dc5;
  for (const char of seed) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % modulo;
}

export function KirpmaKapak({
  seed,
  label,
  decorative = false,
  className,
}: {
  seed: string;
  /** Sol alttaki `gece` çip (düzenleyen adı). */
  label?: ReactNode;
  /** Kapak yanındaki metni tekrar ediyorsa ekran okuyucudan gizlenir. */
  decorative?: boolean;
  className?: string;
}) {
  const index = seedIndex(seed, FRAMES.length);
  const frame = FRAMES[index]!;
  return (
    <div
      data-slot="kirpma-kapak"
      data-kadraj={index}
      aria-hidden={decorative || undefined}
      className={cn('relative overflow-hidden', frame.background, className)}
    >
      <UcSes className={cn('absolute max-w-none', frame.ses)} />
      {label ? (
        <span className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-koro-gece px-3 py-1.5 text-sm font-semibold text-koro-gece-ustu">
          {label}
        </span>
      ) : null}
    </div>
  );
}
