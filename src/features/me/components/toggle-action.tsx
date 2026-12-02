'use client';

import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import type { ButtonVariants } from '@/components/ui/button';

import { type MeAction, runMeAction } from '../actions';

export type ToggleLabels = {
  /** Açma eyleminin düğme metni (ör. "Takip et"). */
  turnOn: string;
  /** Kapatma eyleminin düğme metni (ör. "Takibi bırak"). */
  turnOff: string;
  /** Açıldıktan sonra duyurulan durum (ör. "Takip ediyorsun."). */
  onStatus: string;
  /** Kapatıldıktan sonra duyurulan durum. */
  offStatus: string;
};

/**
 * İki yönlü idempotent eylem (takip et/bırak, sessize al/aç, kaydet/kaldır). Düğme metni bir sonraki eylemi söyler;
 * değişen durum `role="status"` ile duyurulur. `initial` bilinmiyorsa (Go durumu döndürmüyorsa) açma eylemiyle
 * başlar: uç idempotent olduğu için zaten açık olanı yeniden açmak zararsızdır. Sayfa yeniden çizilmez (public sayfa
 * önbellekli kalır; durum yalnız bu bileşende).
 */
export function ToggleAction({
  on,
  off,
  initial,
  labels,
  appearance,
}: {
  on: MeAction;
  off: MeAction;
  initial?: boolean;
  labels: ToggleLabels;
  /** Düğme görünümü, sıradaki eyleme göre (ör. "Takip et" birincil, "Takibi bırak" ikincil); verilmezse `outline`. */
  appearance?: { on?: ButtonVariants; off?: ButtonVariants };
}) {
  const [state, setState] = useState(initial ?? false);
  const [changed, setChanged] = useState(false);
  const next = state ? off : on;
  return (
    <>
      <ActionButton
        run={() => runMeAction(next)}
        appearance={(state ? appearance?.off : appearance?.on) ?? { variant: 'outline' }}
        onDone={() => {
          setState(!state);
          setChanged(true);
        }}
      >
        {state ? labels.turnOff : labels.turnOn}
      </ActionButton>
      <span role="status" className="ms-2 text-sm text-muted-foreground">
        {changed ? (state ? labels.onStatus : labels.offStatus) : null}
      </span>
    </>
  );
}
