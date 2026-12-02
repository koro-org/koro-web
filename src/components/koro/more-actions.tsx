import { EllipsisIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * `⋯` menüsü (07 ilke 3: ikincil eylemler `⋯`'de): yerel `<details>`. JS'siz açılır, sunucuda kapalı çizilir (CSP:
 * satır içi stil ve çalışma anında `<style>` yok), içindeki eylemler kendi durumlarını taşır (ör. yerinde açılan
 * şikâyet formu; Radix menüsü odak dışına tıklanınca kapanıp formu düşürürdü). Simge düğmesinin erişilebilir adı
 * `label`. Ana site boyutu: 44 px hedef.
 */
export function MoreActions({
  label,
  children,
  align = 'end',
  className,
}: {
  label: string;
  children: ReactNode;
  /** Açılan katmanın hizası (dar ekranda başlığın sağında `end`). */
  align?: 'start' | 'end';
  className?: string;
}) {
  return (
    <details data-slot="more-actions" className={cn('group relative', className)}>
      <summary
        aria-label={label}
        title={label}
        className={cn(
          buttonVariants({ variant: 'outline', size: 'icon' }),
          'cursor-pointer list-none [&::-webkit-details-marker]:hidden',
        )}
      >
        <EllipsisIcon aria-hidden="true" />
      </summary>
      <div
        className={cn(
          'absolute top-full z-30 mt-2 flex w-max max-w-[min(20rem,calc(100vw-2rem))] flex-col items-start gap-2 rounded-2xl border bg-popover p-3 text-popover-foreground shadow-card',
          align === 'end' ? 'right-0' : 'left-0',
        )}
      >
        {children}
      </div>
    </details>
  );
}
