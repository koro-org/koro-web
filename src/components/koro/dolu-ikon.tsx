'use client';

// Satır içi SVG yalnız istemci modülünde (WEB-122; gerekçe `koro-isaret.tsx`, kural `src/architecture.test.ts`).
import { cn } from '@/lib/utils';

/*
 * Dolu (filled) ikonlar: lucide'da dolu çeşit yok; yollar koro-design `prototipler/_kaynak/ikonlar.mjs` → `DOLU`
 * (lucide çizimlerinden türetilmiş; lucide ISC lisansı: Copyright (c) Lucide Contributors 2022, portions Cole Bemis
 * 2013-2022 / Feather MIT). Yalnız alt menünün seçili sekmesi içindir (07: seçili = dolu); seçili olmayan sekme
 * lucide-react'in çizgili ikonudur.
 */
const DOLU = {
  ev: (
    <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2h-4.5v-6a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v6H5a2 2 0 0 1-2-2z" />
  ),
  pusula: (
    <path
      fillRule="evenodd"
      d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21Zm4.6 5.9-2.5 6.7-6.7 2.5 2.5-6.7z"
    />
  ),
  bilet: (
    <path
      fillRule="evenodd"
      d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM12.2 6.4h1.6v2.4h-1.6zm0 4.4h1.6v2.4h-1.6zm0 4.4h1.6v2.4h-1.6z"
    />
  ),
  zil: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9z" />
      <path d="M9.6 18.8h4.8a2.4 2.4 0 0 1-4.8 0z" />
    </>
  ),
  kullanici: (
    <>
      <circle cx="12" cy="7" r="4.6" />
      <path d="M3.8 21v-1.4A5.6 5.6 0 0 1 9.4 14h5.2a5.6 5.6 0 0 1 5.6 5.6V21z" />
    </>
  ),
} as const;

export type DoluIkonAdi = keyof typeof DOLU;

/** Dolu ikon (24 × 24 çizim, `currentColor`). Her zaman süstür: anlamı yanındaki etiket taşır. */
export function DoluIkon({ ad, className }: { ad: DoluIkonAdi; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      data-dolu={ad}
      className={cn('size-6 shrink-0', className)}
    >
      {DOLU[ad]}
    </svg>
  );
}
