import type { ReactNode } from 'react';

/**
 * Akarken yerine konan içeriğin kalıcı, kutusuz (`display: contents`) sarmalayıcısı (WEB-199); yerleşime etkisi yok.
 *
 * Next ayrılınan sayfayı gizli `<Activity>`'de tutar; React gizlerken ağacın en üstteki DOM öğelerine `display: none`
 * yazar. İçeriği sırada bekleyen `<Suspense>` sınırında o an yalnız yedek görünüm vardır: içerik bir an sonra
 * gizlenmeden yerine konur ve React onu işleyene dek (ölçüm: 115–290 ms) yeni sayfanın yanında görünür. Kalıcı öğe
 * olunca gizleme ona yazılır, sonradan gelen içerik onun içinde gizli kalır.
 *
 * Sayfanın kendi `<main>`'i için gerekmez: `globals.css`'teki `main ~ main` kuralı yeter. Kullanıldığı yerler: site
 * kabuğunun üst ve alt çubuğu, `<main>`'i layout'ta olan bölümlerin `template.tsx`'i (`architecture.test.ts`).
 */
export function SegmentFrame({ children }: { children: ReactNode }) {
  return <div className="contents">{children}</div>;
}
