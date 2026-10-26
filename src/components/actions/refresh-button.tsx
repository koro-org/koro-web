'use client';

import { useTransition } from 'react';

import { useRouter } from '@/i18n/navigation';

/** Sunucu verisini yeniden okuyan düğme (ör. kapı istatistiği; WEB-010). Yenilenirken `aria-disabled`. */
export function RefreshButton({
  children,
  pendingLabel,
}: {
  children: string;
  pendingLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-disabled={pending || undefined}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
