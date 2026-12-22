import { IskeletListesi } from '@/components/koro/iskelet';
import { cn } from '@/lib/utils';

import { GizliBaslik, SAYFA_GENISLIGI, SayfaBasligi } from './site-page';

/**
 * Kişisel alan ekranlarının yükleniyor hâli (koro-design `iskeletSatirlar` / `iskeletKart`: ilk kart canlı üç ses,
 * dönen gösterge yok; WEB-111). Segmentin `loading.tsx`'i kullanır; başlık görünür kalır (prototipte de), başlıksız
 * ekranlarda görünmez `h1`.
 */
export function SayfaYukleniyor({
  title,
  label,
  count = 4,
  width,
  visibleTitle = true,
  main = true,
}: {
  title: string;
  /** "Bildirimler yükleniyor" (ekran okuyucu + canlı kartın yazısı). */
  label: string;
  count?: number;
  width?: keyof typeof SAYFA_GENISLIGI;
  visibleTitle?: boolean;
  main?: boolean;
}) {
  const body = (
    <div className={cn(width ? SAYFA_GENISLIGI[width] : undefined)}>
      {visibleTitle ? <SayfaBasligi>{title}</SayfaBasligi> : <GizliBaslik>{title}</GizliBaslik>}
      <IskeletListesi count={count} liveLabel={label} label={`${label}…`} />
    </div>
  );
  return main ? (
    <main id="main" aria-busy="true">
      {body}
    </main>
  ) : (
    body
  );
}
