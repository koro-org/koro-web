import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Sayı kutucukları (WEB-048b): kapı sayaçları, panel/yönetim istatistikleri (KPI). `<dl>` ızgarası; her kutucuk ad
 * (`dt`), değer (`dd`, büyük, eş genişlikli rakam) ve isteğe bağlı açıklama. Değer biçimi çağıranda (Go'nun sayısı,
 * `format.number`); burada hesap yok.
 */
export function StatGrid({ className, ...props }: ComponentProps<'dl'>) {
  return (
    <dl
      className={cn('mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4', className)}
      {...props}
    />
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border bg-card px-3 py-2 sm:px-4 sm:py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
      {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}
