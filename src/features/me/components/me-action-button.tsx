'use client';

import { ActionButton } from '@/components/actions/action-button';
import { useRouter } from '@/i18n/navigation';

import { type MeAction, runMeAction } from '../actions';

/**
 * Sunucuda çizilen listelerin satır eylemi (okundu işaretle, takibi bırak, üyelikten ayrıl …). Başarıdan sonra sayfa
 * sunucuda yeniden çizilir (`router.refresh()`): liste Go'nun güncel yanıtını gösterir, istemcide veri kopyası yok.
 */
export function MeActionButton({
  action,
  label,
  confirm,
}: {
  action: MeAction;
  label: string;
  confirm?: string;
}) {
  const router = useRouter();
  return (
    <ActionButton run={() => runMeAction(action)} confirm={confirm} onDone={() => router.refresh()}>
      {label}
    </ActionButton>
  );
}
