import { type ReactNode, Suspense } from 'react';

import { cn } from '@/lib/utils';

import { ArriveWhole } from './arrive-whole';

/**
 * Genel sayfanın sonradan gelen içerik bölümü (WEB-225): `<Suspense>` + `ArriveWhole`. JavaScript'siz okurda
 * `globals.css` (`scripting: none`) yedeği gizler, bölümü sayfadaki yerinde açar; JS'li okurda düz `<Suspense>`'tir
 * (sarmalayıcı kutusuz). Oturuma göre değişen delikte kullanılmaz: orada JS'siz okur yedeği görür (WEB-151).
 *
 * - `order`: sayfadaki sıra (1–5); parçalar belgeye bitiş sırasıyla yazılır.
 * - Yedeğin kökü `data-gec-yedek`, bölümün **altındaki** kardeşlerin `<main>`'e bağlı olanı `data-gec-ardi` taşır.
 */
export function LateSection({
  order,
  fallback,
  className,
  children,
}: {
  order: 1 | 2 | 3 | 4 | 5;
  fallback: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <ArriveWhole>
        <div data-gec={order} className={cn('contents', className)}>
          {children}
        </div>
      </ArriveWhole>
    </Suspense>
  );
}
