import { cn } from '@/lib/utils';

/**
 * Yükleniyor göstergesi: dönen halka + metin. Halka süs (`aria-hidden`); metin ekran okuyucuya `role="status"` ile
 * söylenir. Hareket azaltma tercihinde dönmez.
 */
export function Spinner({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm', className)}>
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
      />
      <span>{label}</span>
    </span>
  );
}
