import { unstable_rethrow } from 'next/navigation';

import { loadClubHomeSummary } from '@/features/club/server/home';
import type { OrgContext } from '@/features/org/server/context';
import { isMfaRequired } from '@/lib/api/http';

import {
  clubPendingView,
  type DeliveryPending,
  hasCommerceTodos,
  pendingHrefs,
  pendingView,
} from './pending';
import { PendingMenu, type PendingMenuState } from './pending-menu';
import { loadCompanyHomeStats, loadCompanyHomeSummary } from './summary';

/**
 * Kabuğun bekleyenler yuvası (WEB-167; sunucu bileşeni, kabukta `Suspense` içinde): şirket özetini, özette ticaret
 * işleri varsa özetin dönemiyle istatistiği okur (teslim bekleyen kalemler) ve menüyü çizer. İşe alım rolünde yalnız
 * adım gelir (WEB-188): istatistik okunmaz. Go 403 (MFA eksikliği dahil; uyarı sayfada) ya da yanıtta şirket işi yok → hiçbir şey. Okuma hatası (5xx/ağ) kabuğu düşürmez: özet okunamazsa menü "yüklenemedi", istatistik okunamazsa okunan satırlar
 * + "bir kısmı gösterilemedi" der; ikisinde de "bekleyen yok" demez. Oturum düşmesi ve Next sinyalleri yeniden fırlar.
 */
export async function PendingSlot({ ctx }: { ctx: OrgContext }) {
  if (ctx.kind === 'club') return <ClubPendingSlot ctx={ctx} />;
  let state: PendingMenuState;
  let range;
  try {
    const summary = await loadCompanyHomeSummary(ctx.orgId);
    if (pendingView(summary?.todos).kind === 'gizli' || !summary) return null;
    range = summary.range;
    let delivery: DeliveryPending;
    if (hasCommerceTodos(summary.todos)) {
      try {
        const stats = await loadCompanyHomeStats(ctx.orgId, range.from, range.to);
        delivery = stats?.sponsorship.awaiting_delivery;
      } catch (error) {
        unstable_rethrow(error);
        delivery = 'hata';
      }
    }
    state = pendingView(summary.todos, delivery) as PendingMenuState;
  } catch (error) {
    unstable_rethrow(error);
    if (isMfaRequired(error)) return null;
    state = { kind: 'hata' };
  }
  return <PendingMenu state={state} hrefs={pendingHrefs(ctx.paths, range)} />;
}

/** Kulübün bekleyenleri (WEB-197): yalnız özetin işleri. Hassas kulüpte platform personeline Go 404 → menü yok. */
async function ClubPendingSlot({ ctx }: { ctx: OrgContext }) {
  let state: PendingMenuState;
  try {
    const view = clubPendingView((await loadClubHomeSummary(ctx.orgId))?.todos);
    if (view.kind === 'gizli') return null;
    state = view;
  } catch (error) {
    unstable_rethrow(error);
    if (isMfaRequired(error)) return null;
    state = { kind: 'hata' };
  }
  return <PendingMenu state={state} hrefs={pendingHrefs(ctx.paths)} />;
}
