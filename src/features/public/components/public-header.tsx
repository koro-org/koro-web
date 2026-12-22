import { Suspense } from 'react';

import { SegmentFrame } from '@/components/shell/segment-frame';
import { SiteBottomBarFor, SiteHeaderFor } from '@/features/auth/components/site-chrome';
import { getOptionalUser } from '@/features/auth/server/current-user';

/**
 * Public kabuğun üst çubuğu (07 §3.1, WEB-094). Oturum cookie'si varsa Go'ya kim olduğu sorulur (`getOptionalUser`;
 * geçersiz oturumda yönlendirme yok, oturumsuz görünüm): oturumlu menü + hesap menüsü. Kişisel okuma önbellek dışı
 * `<Suspense>` deliğinde; yedek görünüm oturumsuz üst çubuk (botlar cookie taşımaz, gördükleri budur);
 * giriş bağlantıları oturum belli olana dek etkisiz (WEB-151). `SegmentFrame`: layout'un kökünde `<Suspense>` (WEB-199).
 */
export function PublicHeader() {
  return (
    <SegmentFrame>
      <Suspense fallback={<SiteHeaderFor me={null} pending />}>
        <ResolvedHeader />
      </Suspense>
    </SegmentFrame>
  );
}

async function ResolvedHeader() {
  return <SiteHeaderFor me={await getOptionalUser()} />;
}

/** Public sayfalarda mobil alt çubuk: yalnız oturum açıkken (07 §3.1). */
export function PublicBottomBar() {
  return (
    <SegmentFrame>
      <Suspense fallback={null}>
        <ResolvedBottomBar />
      </Suspense>
    </SegmentFrame>
  );
}

async function ResolvedBottomBar() {
  return (await getOptionalUser()) ? <SiteBottomBarFor /> : null;
}
