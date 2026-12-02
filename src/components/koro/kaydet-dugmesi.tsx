'use client';

import { BookmarkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

/**
 * Kartın kaydet simgesi (07 Ç-1: kartta tek etkileşimli kardeş öğe). Denetimli görünüm: durumu ve isteği çağıran
 * yönetir (etkinlik kaydetme ucu henüz yok; WEB-097 notu). `aria-pressed` ile iki durumlu düğme; adı etkinlik
 * başlığını taşır, liste içinde ayırt edilir. Hedef 44 px, simge 20 px.
 */
export function KaydetDugmesi({
  title,
  pressed,
  onPressedChange,
  busy = false,
  className,
}: {
  title: string;
  pressed: boolean;
  onPressedChange: (next: boolean) => void;
  busy?: boolean;
  className?: string;
}) {
  const t = useTranslations('koro.event');
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={t('saveLabel', { title })}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={() => {
        if (!busy) onPressedChange(!pressed);
      }}
      className={cn(
        'inline-flex size-11 items-center justify-center rounded-full border bg-card/90 text-foreground shadow-sm transition-colors hover:bg-accent focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:opacity-60',
        className,
      )}
    >
      <BookmarkIcon aria-hidden="true" className={cn('size-5', pressed && 'fill-current')} />
    </button>
  );
}
